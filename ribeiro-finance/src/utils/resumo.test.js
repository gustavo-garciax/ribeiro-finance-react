// Dados inventados. Rodar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorySlices, installmentFigures, monthFigures, runningTotal } from './resumo.js';

const now = new Date(2027, 0, 10, 12); // 10 de janeiro: o mês anterior é de outro ano
const tx = (date, amount, category, type = 'expense') => ({ date, amount, category, type });

test('soma dia a dia', () => {
  assert.deepEqual(runningTotal([10, 5, 2]), [10, 15, 17]);
  assert.deepEqual(runningTotal([]), []);
});

test('mês: totais, linha e comparação com o mesmo trecho do mês anterior', () => {
  const m = monthFigures([
    tx('2027-01-02', 100, 'Lazer'), tx('2027-01-20', 50, 'Lazer'), tx('2027-01-05', 900, null, 'income'),
    tx('2026-12-10', 70, 'Lazer'), tx('2026-12-11', 999, 'Lazer'), tx('2026-06-01', 5, 'Lazer'),
  ], now);
  assert.equal(m.expense, 150);
  assert.equal(m.left, 750);
  assert.equal(m.count, 3);
  assert.equal(m.lines.expense.length, 10);
  assert.equal(m.lines.expense.at(-1), 150); // a data à frente não some da linha
  assert.equal(m.before.expense, 70);
  assert.deepEqual(m.expense6, [0, 0, 0, 0, 1069, 150]);
});

test('sem lançamentos fica tudo em zero', () => {
  const m = monthFigures([], now);
  assert.equal(m.left, 0);
  assert.deepEqual(m.income6, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(categorySlices([]), []);
});

test('parcelas do mês, dos próximos e as próximas em aberto', () => {
  const p = installmentFigures([
    { id: 'a', description: 'Fogão', totalAmount: 400, installments: 4, firstDue: '2026-12-15', paidCount: 1 },
    { id: 'b', description: 'Tênis', totalAmount: 90, installments: 3, firstDue: '2027-01-05', paidCount: 1 },
  ], now);
  assert.equal(p.total, 130);
  assert.equal(p.count, 2);
  assert.equal(p.paid, 1);
  assert.deepEqual(p.next6, [130, 130, 130, 0, 0, 0]);
  assert.deepEqual(p.next.map((r) => `${r.plan.id}${r.n}`), ['a2', 'b2', 'a3', 'b3']);
});

test('categorias: só gastos, 6 maiores e o resto em Outros', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const list = [...names.map((n, i) => tx('2027-01-03', 70 - i * 10, n)), tx('2027-01-03', 5, 'Outros'), tx('2026-12-03', 1000, 'A'), tx('2027-01-03', 999, null, 'income')];
  const s = categorySlices(list, '2027-01');
  assert.deepEqual(s.map((c) => c.name), ['A', 'B', 'C', 'D', 'E', 'F', 'Outros']);
  assert.equal(s.at(-1).value, 15);
  assert.equal(Math.round(s.reduce((acc, c) => acc + c.share, 0)), 100);
  assert.equal(categorySlices(list)[0].value, 1070);
});
