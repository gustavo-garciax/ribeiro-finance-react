import { useState, useCallback, useMemo, useEffect } from 'react';
import { generateId, parseDate } from '../utils/formatters';
import { transactionService } from '../services/api';
import { FinanceContext } from './financeContextInstance';

// Categorias padrão do sistema
const DEFAULT_CATEGORIES = [
  { id: 'cat-1', name: 'Alimentação', icon: 'utensils', color: '#F97316' },
  { id: 'cat-2', name: 'Moradia', icon: 'home', color: '#3B82F6' },
  { id: 'cat-3', name: 'Transporte', icon: 'car', color: '#8B5CF6' },
  { id: 'cat-4', name: 'Saúde', icon: 'heart-pulse', color: '#EC4899' },
  { id: 'cat-5', name: 'Lazer', icon: 'gamepad-2', color: '#10B981' },
  { id: 'cat-6', name: 'Educação', icon: 'graduation-cap', color: '#06B6D4' },
  { id: 'cat-7', name: 'Outros', icon: 'ellipsis', color: '#94A3B8' },
];

// O Supabase devolve colunas "numeric" como texto ("150.00").
// Aqui convertemos para número para o resto do app não quebrar.
function normalizeTransaction(t) {
  return { ...t, amount: Number(t.amount) };
}

export function FinanceProvider({ children }) {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [goals, setGoals] = useState([]);
  const [monthlyData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Carrega as transações do banco quando o app abre
  useEffect(() => {
    async function load() {
      try {
        const data = await transactionService.getAll();
        setTransactions(data.map(normalizeTransaction));
      } catch (err) {
        console.error('Erro ao carregar transações:', err);
        setError(err);
      } finally {
        setLoading(false);
      }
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

  // --- Metas (ainda em memória) ---

  const addGoal = useCallback((goal) => {
    const newGoal = {
      ...goal,
      id: goal.id || generateId(),
      currentAmount: goal.currentAmount || 0,
    };
    setGoals((prev) => [...prev, newGoal]);
    return newGoal;
  }, []);

  const removeGoal = useCallback((id) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const addToGoal = useCallback((goalId, amount) => {
    setGoals((prev) =>
      prev.map((g) =>
        g.id === goalId
          ? { ...g, currentAmount: g.currentAmount + amount }
          : g
      )
    );
  }, []);

  // --- Categorias (ainda em memória) ---

  const addCategory = useCallback((category) => {
    const newCategory = {
      ...category,
      id: category.id || generateId(),
      icon: 'ellipsis',
    };
    setCategories((prev) => [...prev, newCategory]);
    return newCategory;
  }, []);

  const removeCategory = useCallback((id) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }, []);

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
      monthlyData,
      loading,
      error,
      addTransaction,
      updateTransaction,
      removeTransaction,
      addCategory,
      removeCategory,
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
      monthlyData,
      loading,
      error,
      addTransaction,
      updateTransaction,
      removeTransaction,
      addCategory,
      removeCategory,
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
