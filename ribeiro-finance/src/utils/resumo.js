// Números da Visão geral (sem React, para dar para testar).
import { buildRows } from './parcelas.js';

export const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthAt = (now, k) => new Date(now.getFullYear(), now.getMonth() + k, 1);
const sum = (list) => list.reduce((acc, n) => acc + n, 0);

// [10, 5, 2] → [10, 15, 17]
export function runningTotal(values) {
  const totals = [];
  for (const v of values) totals.push((totals.at(-1) ?? 0) + v);
  return totals;
}

// Entradas e gastos: o mês, o mesmo trecho do mês anterior, dia a dia e os últimos 6 meses
export function monthFigures(transactions, now) {
  const current = monthKey(now);
  const previous = monthKey(monthAt(now, -1));
  const today = now.getDate();
  const byMonth = { income: {}, expense: {} };
  const daily = { income: Array(today).fill(0), expense: Array(today).fill(0) };
  const before = { income: 0, expense: 0 };
  let count = 0;

  for (const t of transactions) {
    const kind = t.type === 'income' ? 'income' : 'expense';
    const value = Math.abs(t.amount);
    const month = t.date.slice(0, 7);
    const day = Number(t.date.slice(8, 10));
    byMonth[kind][month] = (byMonth[kind][month] ?? 0) + value;
    if (month === current) {
      count += 1;
      // Lançamento com data à frente entra no último ponto, para a linha bater com o total
      daily[kind][Math.min(day, today) - 1] += value;
    }
    if (month === previous && day <= today) before[kind] += value;
  }

  const last6 = [-5, -4, -3, -2, -1, 0].map((k) => monthKey(monthAt(now, k)));
  const income = byMonth.income[current] ?? 0;
  const expense = byMonth.expense[current] ?? 0;
  return {
    income,
    expense,
    left: income - expense,
    count,
    before,
    lines: { income: runningTotal(daily.income), expense: runningTotal(daily.expense) },
    income6: last6.map((m) => byMonth.income[m] ?? 0),
    expense6: last6.map((m) => byMonth.expense[m] ?? 0),
  };
}

// Parcelas que vencem neste mês, nos próximos e as próximas em aberto
export function installmentFigures(plans, now) {
  const rows = plans.flatMap((plan) => buildRows(plan, now).map((row) => ({ ...row, plan })));
  const dueIn = (k) => rows.filter((r) => monthKey(r.due) === monthKey(monthAt(now, k)));
  const month = dueIn(0);
  return {
    total: sum(month.map((r) => r.amount)),
    count: month.length,
    paid: month.filter((r) => r.paid).length,
    next6: [0, 1, 2, 3, 4, 5].map((k) => sum(dueIn(k).map((r) => r.amount))),
    next: rows.filter((r) => !r.paid).sort((a, b) => a.due - b.due).slice(0, 4),
  };
}

// Gastos por categoria, da maior para a menor. Além de 6, o resto entra em "Outros".
// month: 'AAAA-MM' ou null para todo o período
export function categorySlices(transactions, month = null) {
  const totals = {};
  for (const t of transactions) {
    if (t.type === 'income' || (month && t.date.slice(0, 7) !== month)) continue;
    const name = t.category || 'Outros';
    totals[name] = (totals[name] ?? 0) + Math.abs(t.amount);
  }
  const named = Object.entries(totals)
    .filter(([name, value]) => name !== 'Outros' && value > 0)
    .sort((a, b) => b[1] - a[1]);
  const slices = named.slice(0, 6).map(([name, value]) => ({ name, value }));
  const rest = sum(named.slice(6).map(([, value]) => value)) + (totals.Outros ?? 0);
  if (rest > 0) slices.push({ name: 'Outros', value: rest });
  const total = sum(slices.map((s) => s.value));
  return slices.map((s) => ({ ...s, share: (s.value / total) * 100 }));
}
