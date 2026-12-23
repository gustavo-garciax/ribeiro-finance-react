import { useState, useCallback, useMemo, useEffect } from 'react';
import { parseDate, getCategoryColor as getDefaultCategoryColor } from '../utils/formatters';
import {
  transactionService, goalService, categoryService, balanceService, installmentService,
  bankSyncService, categoryRuleService,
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

function normalizeBankSync(s) {
  return s
    ? {
        appUpdatedAt: s.app_updated_at,
        automatic: s.updated_by === 'auto',
        bankCollectedAt: s.bank_collected_at,
        lastFailureAt: s.last_failure_at,
        failureAutomatic: s.last_failure_by === 'auto',
      }
    : null;
}

export function FinanceProvider({ children }) {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [goals, setGoals] = useState([]);
  const [balance, setBalanceState] = useState(null); // saldo do banco: { amount, setAt } ou null
  const [installmentPlans, setInstallmentPlans] = useState([]);
  const [bank, setBank] = useState(null); // última resposta da atualização do banco
  const [bankSync, setBankSync] = useState(null); // horário da última atualização (botão ou automática)
  const [monthlyData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Carrega gastos, metas e categorias do banco quando o app abre.
  // allSettled: se uma tabela falhar, as outras ainda carregam.
  useEffect(() => {
    async function load() {
      const [txResult, goalsResult, catsResult, balanceResult, plansResult, syncResult] = await Promise.allSettled([
        transactionService.getAll(),
        goalService.getAll(),
        categoryService.getAll(),
        balanceService.get(),
        installmentService.getAll(),
        bankSyncService.getStatus(),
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
        setError(balanceResult.reason);
      }

      if (plansResult.status === 'fulfilled') {
        setInstallmentPlans(plansResult.value.map(normalizePlan));
      } else {
        console.error('Erro ao carregar parcelas:', plansResult.reason);
        setError(plansResult.reason);
      }

      if (syncResult.status === 'fulfilled') {
        setBankSync(normalizeBankSync(syncResult.value));
      } else {
        console.error('Erro ao carregar o horário da atualização:', syncResult.reason);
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
    const before = transactions.find((t) => t.id === id);
    const saved = await transactionService.update(id, {
      description: transaction.description,
      amount: transaction.amount,
      category: transaction.category,
      date: transaction.date,
    });
    const updated = normalizeTransaction(saved);
    setTransactions((prev) => prev.map((t) => (t.id === id ? updated : t)));

    // Treino: salvou um gasto do Bradesco que tem loja/pessoa identificada?
    // Guarda a regra (ou confirma, se já existir) e corrige as outras do mesmo
    // lugar que estão em "Outros". Trocar para "Outros" apaga a regra.
    // Se a regra falhar, a edição já está salva.
    const key = before?.match_key;
    if (before?.source === 'pluggy' && before.type === 'expense' && key) {
      try {
        if (updated.category === 'Outros') {
          if (before.category !== 'Outros') await categoryRuleService.remove(key);
        } else {
          await categoryRuleService.save(key, updated.category);
          const changed = await categoryRuleService.applyToUncategorized(key, updated.category);
          if (changed > 0) {
            setTransactions((prev) => prev.map((t) => (
              t.source === 'pluggy' && t.match_key === key && t.type === 'expense' && (!t.category || t.category === 'Outros')
                ? { ...t, category: updated.category }
                : t
            )));
          }
        }
      } catch (err) {
        console.error('Erro ao salvar a regra de categoria:', err);
      }
    }
    return updated;
  }, [transactions]);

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

  // --- Banco (Pluggy) ---

  // Chama a Edge Function, que grava as transações no banco sem duplicar,
  // e depois recarrega a lista para mostrar o que entrou.
  const syncBank = useCallback(async () => {
    const result = await bankSyncService.sync();
    setBank(result);
    const [fresh, freshBalance, freshSync] = await Promise.all([
      transactionService.getAll(),
      balanceService.get(),
      // Sem o horário, os dados novos continuam valendo
      bankSyncService.getStatus().catch((err) => {
        console.error('Erro ao carregar o horário da atualização:', err);
        return null;
      }),
    ]);
    setTransactions(fresh.map(normalizeTransaction));
    setBalanceState(normalizeBalance(freshBalance));
    if (freshSync) setBankSync(normalizeBankSync(freshSync));
    return result;
  }, []);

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

  // Resumo do mês atual: quanto entrou, quanto saiu e quanto sobrou.
  // Soma tudo do mês (manuais e importados do banco), pela data da transação.
  const getMonthSummary = useCallback(() => {
    const now = new Date();
    let income = 0;
    let expenses = 0;
    let count = 0;
    transactions.forEach((t) => {
      const date = parseDate(t.date);
      if (date.getMonth() !== now.getMonth() || date.getFullYear() !== now.getFullYear()) return;
      count += 1;
      if (t.type === 'income') income += Math.abs(t.amount);
      else if (t.type === 'expense') expenses += Math.abs(t.amount);
    });
    return { income, expenses, left: income - expenses, count };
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
      bank,
      bankSync,
      syncBank,
      monthlyData,
      loading,
      error,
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
      getMonthSummary,
      getUniqueCategories,
      getTransactionCount,
    }),
    [
      transactions,
      categories,
      goals,
      balance,
      installmentPlans,
      bank,
      bankSync,
      syncBank,
      monthlyData,
      loading,
      error,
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
      getMonthSummary,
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
