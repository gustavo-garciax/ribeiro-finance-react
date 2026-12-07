import { useState, useCallback, useMemo, useEffect } from 'react';
import { parseDate, getCategoryColor as getDefaultCategoryColor } from '../utils/formatters';
import {
  transactionService, goalService, categoryService, balanceService, installmentService,
} from '../services/api';
import { FinanceContext } from './financeContextInstance';

// O Supabase devolve colunas "numeric" como texto ("150.00").
// Aqui convertemos para número para o resto do app não quebrar.
function normalizeTransaction(t) {
  return { ...t, amount: Number(t.amount) };
}

// No banco as colunas são snake_case; no app usamos camelCase.
function normalizeGoal(g) {
  return {
    id: g.id,
    name: g.name,
    targetAmount: Number(g.target_amount),
    currentAmount: Number(g.current_amount),
    deadline: g.deadline,
  };
}

function normalizePlan(p) {
  return {
    id: p.id,
    description: p.description,
    totalAmount: Number(p.total_amount),
    installments: p.installments,
    firstDue: p.first_due,
    paidCount: p.paid_count,
  };
}

function normalizeBalance(b) {
  return b ? { amount: Number(b.amount), setAt: b.set_at } : null;
}

export function FinanceProvider({ children }) {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [goals, setGoals] = useState([]);
  const [balance, setBalanceState] = useState(null); // { amount, setAt } ou null
  const [installmentPlans, setInstallmentPlans] = useState([]);
  const [monthlyData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Carrega gastos, metas e categorias do banco quando o app abre.
  // allSettled: se uma tabela falhar, as outras ainda carregam.
  useEffect(() => {
    async function load() {
      const [txResult, goalsResult, catsResult, balanceResult, plansResult] = await Promise.allSettled([
        transactionService.getAll(),
        goalService.getAll(),
        categoryService.getAll(),
        balanceService.get(),
        installmentService.getAll(),
      ]);

      if (txResult.status === 'fulfilled') {
        setTransactions(txResult.value.map(normalizeTransaction));
      } else {
        console.error('Erro ao carregar transações:', txResult.reason);
        setError(txResult.reason);
      }

      if (goalsResult.status === 'fulfilled') {
        setGoals(goalsResult.value.map(normalizeGoal));
      } else {
        console.error('Erro ao carregar metas:', goalsResult.reason);
        setError(goalsResult.reason);
      }

      if (catsResult.status === 'fulfilled') {
        setCategories(catsResult.value);
      } else {
        console.error('Erro ao carregar categorias:', catsResult.reason);
        setError(catsResult.reason);
      }

      // Sem saldo salvo (ou tabela ainda não criada): o card pede para informar
      if (balanceResult.status === 'fulfilled') {
        setBalanceState(normalizeBalance(balanceResult.value));
      } else {
        console.error('Erro ao carregar saldo:', balanceResult.reason);
      }

      if (plansResult.status === 'fulfilled') {
        setInstallmentPlans(plansResult.value.map(normalizePlan));
      } else {
        console.error('Erro ao carregar parcelas:', plansResult.reason);
      }

      setLoading(false);
    }
    load();
  }, []);

  // --- Transações ---

  const addTransaction = useCallback(async (transaction) => {
    const saved = await transactionService.create({
      description: transaction.description,
      amount: transaction.amount,
      type: transaction.type,
      category: transaction.category,
      date: transaction.date,
    });
    const newTransaction = normalizeTransaction(saved);
    setTransactions((prev) => [newTransaction, ...prev]);
    return newTransaction;
  }, []);

  const updateTransaction = useCallback(async (id, transaction) => {
    const saved = await transactionService.update(id, {
      description: transaction.description,
      amount: transaction.amount,
      category: transaction.category,
      date: transaction.date,
    });
    const updated = normalizeTransaction(saved);
    setTransactions((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  }, []);

  const removeTransaction = useCallback(async (id) => {
    await transactionService.delete(id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // --- Metas (salvas no banco) ---

  const addGoal = useCallback(async (goal) => {
    const saved = await goalService.create({
      name: goal.name,
      target_amount: goal.targetAmount,
      deadline: goal.deadline || null,
    });
    const newGoal = normalizeGoal(saved);
    setGoals((prev) => [...prev, newGoal]);
    return newGoal;
  }, []);

  const removeGoal = useCallback(async (id) => {
    await goalService.delete(id);
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const addToGoal = useCallback(async (goalId, amount) => {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;
    const saved = await goalService.update(goalId, {
      current_amount: goal.currentAmount + amount,
    });
    const updated = normalizeGoal(saved);
    setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
    return updated;
  }, [goals]);

  // --- Saldo (salvo no banco) ---

  // Grava "quanto eu tenho agora". A partir daqui, cada gasto novo desconta.
  const setBalance = useCallback(async (amount) => {
    const saved = await balanceService.set(amount);
    const normalized = normalizeBalance(saved);
    setBalanceState(normalized);
    return normalized;
  }, []);

  // Saldo atual = valor informado + entradas − gastos lançados depois dele.
  // Usa o created_at (quando o gasto foi lançado), não a data do gasto:
  // um gasto de ontem lançado hoje também sai do saldo.
  const getCurrentBalance = useCallback(() => {
    if (!balance) return null;
    const since = new Date(balance.setAt).getTime();
    let spent = 0;
    let received = 0;
    transactions.forEach((t) => {
      if (!t.created_at || new Date(t.created_at).getTime() <= since) return;
      if (t.type === 'income') received += Math.abs(t.amount);
      else if (t.type === 'expense') spent += Math.abs(t.amount);
    });
    return {
      base: balance.amount,
      setAt: balance.setAt,
      spent,
      received,
      current: balance.amount + received - spent,
    };
  }, [balance, transactions]);

  // --- Parcelas (salvas no banco) ---

  const addInstallmentPlan = useCallback(async (plan) => {
    const saved = await installmentService.create({
      description: plan.description,
      total_amount: plan.totalAmount,
      installments: plan.installments,
      first_due: plan.firstDue,
      paid_count: plan.paidCount,
    });
    const newPlan = normalizePlan(saved);
    setInstallmentPlans((prev) => [newPlan, ...prev]);
    return newPlan;
  }, []);

  // Quantas parcelas já foram pagas (sempre as primeiras, em ordem)
  const setInstallmentsPaid = useCallback(async (id, paidCount) => {
    const saved = await installmentService.update(id, { paid_count: paidCount });
    const updated = normalizePlan(saved);
    setInstallmentPlans((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  }, []);

  const removeInstallmentPlan = useCallback(async (id) => {
    await installmentService.delete(id);
    setInstallmentPlans((prev) => prev.filter((p) => p.id !== id));
  }, []);

  // --- Categorias (salvas no banco) ---

  const addCategory = useCallback(async (category) => {
    const saved = await categoryService.create({
      name: category.name,
      color: category.color,
      icon: 'ellipsis',
    });
    setCategories((prev) => [...prev, saved]);
    return saved;
  }, []);

  const removeCategory = useCallback(async (id) => {
    await categoryService.delete(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // Cor da categoria: a que o usuário salvou; se não achar, a cor padrão
  const getCategoryColor = useCallback((name) => {
    const found = categories.find((c) => c.name === name);
    return found?.color ?? getDefaultCategoryColor(name);
  }, [categories]);

  // --- Cálculos e agregações (iguais ao original) ---

  const getMonthlyTotals = useCallback(() => {
    const totals = {};
    transactions.forEach((t) => {
      const date = parseDate(t.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!totals[monthKey]) {
        totals[monthKey] = { month: monthKey, total: 0 };
      }
      if (t.type === 'expense') {
        totals[monthKey].total += Math.abs(t.amount);
      }
    });
    return Object.values(totals).sort((a, b) => a.month.localeCompare(b.month));
  }, [transactions]);

  const getCategoryTotals = useCallback(() => {
    const totals = {};
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const cat = t.category || 'Outros';
        if (!totals[cat]) {
          totals[cat] = 0;
        }
        totals[cat] += Math.abs(t.amount);
      });

    return Object.entries(totals).map(([name, value]) => ({
      name,
      value,
    }));
  }, [transactions]);

  const getTotalExpenses = useCallback(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    return transactions
      .filter((t) => {
        const date = parseDate(t.date);
        return (
          t.type === 'expense' &&
          date.getMonth() === currentMonth &&
          date.getFullYear() === currentYear
        );
      })
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  }, [transactions]);

  const getUniqueCategories = useCallback(() => {
    const usedCategories = new Set(transactions.map((t) => t.category));
    return usedCategories.size;
  }, [transactions]);

  const getTransactionCount = useCallback(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    return transactions.filter((t) => {
      const date = parseDate(t.date);
      return (
        date.getMonth() === currentMonth &&
        date.getFullYear() === currentYear
      );
    }).length;
  }, [transactions]);

  const value = useMemo(
    () => ({
      transactions,
      categories,
      goals,
      balance,
      installmentPlans,
      monthlyData,
      loading,
      error,
      setBalance,
      getCurrentBalance,
      addInstallmentPlan,
      setInstallmentsPaid,
      removeInstallmentPlan,
      addTransaction,
      updateTransaction,
      removeTransaction,
      addCategory,
      removeCategory,
      getCategoryColor,
      addGoal,
      removeGoal,
      addToGoal,
      getMonthlyTotals,
      getCategoryTotals,
      getTotalExpenses,
      getUniqueCategories,
      getTransactionCount,
    }),
    [
      transactions,
      categories,
      goals,
      balance,
      installmentPlans,
      monthlyData,
      loading,
      error,
      setBalance,
      getCurrentBalance,
      addInstallmentPlan,
      setInstallmentsPaid,
      removeInstallmentPlan,
      addTransaction,
      updateTransaction,
      removeTransaction,
      addCategory,
      removeCategory,
      getCategoryColor,
      addGoal,
      removeGoal,
      addToGoal,
      getMonthlyTotals,
      getCategoryTotals,
      getTotalExpenses,
      getUniqueCategories,
      getTransactionCount,
    ]
  );

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
}
