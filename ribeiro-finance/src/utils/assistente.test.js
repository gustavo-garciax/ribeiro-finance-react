// Dados inventados. Rodar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HABITS, answer, buildTips, goalStatus, habitOfTheDay, monthNumbers, openInstallments } from './assistente.js';
import { buildRows, splitAmount } from './parcelas.js';

const day = (iso, h = 10) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h); };
const nbsp = (s) => s.replace(/\u00a0/g, ' ');
const tx = (date, amount, category, type = 'expense') => ({ date, amount, category, type });
const plan = (o) => ({ id: 'p', description: 'Fogão', totalAmount: 400, installments: 4, firstDue: '2027-01-15', paidCount: 0, ...o });
const empty = { transactions: [], goals: [], balance: null, installmentPlans: [], bankSync: null };
const ids = (data, today, opts) => buildTips({ ...empty, ...data }, today, opts).map((t) => t.id);
const tip = (data, id, today, opts) => buildTips({ ...empty, ...data }, today, opts).find((t) => t.id === id);

test('sem dados não inventa dica', () => {
  assert.deepEqual(ids({}, day('2027-01-10')), []);
});

test('parcelas: centavos na última, dia 31 em mês curto, situação', () => {
  assert.deepEqual(splitAmount(100, 3), [33.33, 33.33, 33.34]);
  const rows = buildRows(plan({ firstDue: '2027-01-31', installments: 2 }), day('2027-02-10'));
  assert.equal(rows[1].due.getDate(), 28);
  assert.equal(rows[0].status, 'Atrasada');
});

test('a próxima parcela em aberto pula as pagas, a partir do 1º vencimento', () => {
  const [next] = openInstallments([plan({ paidCount: 1 })], day('2027-01-10'));
  assert.equal(next.n, 2);
  assert.equal(next.due.getMonth(), 1);
});

test('véspera, dia e atraso, em qualquer hora do dia', () => {
  const installmentPlans = [plan()];
  for (const h of [0, 23]) {
    assert.match(tip({ installmentPlans }, 'parcelas-perto', day('2027-01-14', h)).title, /1 parcela vence amanhã/);
    assert.match(tip({ installmentPlans }, 'parcelas-perto', day('2027-01-15', h)).title, /1 parcela vence hoje/);
    assert.match(tip({ installmentPlans }, 'parcelas-atrasadas', day('2027-01-16', h)).title, /1 parcela atrasada/);
  }
  assert.ok(!ids({ installmentPlans }, day('2027-01-13')).includes('parcelas-perto'));
  assert.ok(!ids({ installmentPlans: [plan({ paidCount: 1 })] }, day('2027-01-16')).includes('parcelas-atrasadas'));
});

test('plano quitado não gera aviso', () => {
  assert.deepEqual(ids({ installmentPlans: [plan({ paidCount: 4 })] }, day('2027-06-01')), []);
});

test('saldo oculto não aparece em dica nem em resposta', () => {
  const data = { installmentPlans: [plan()], balance: { amount: 37.21 } };
  const today = day('2027-01-10');
  assert.match(nbsp(tip(data, 'saldo-nao-cobre', today).text), /Faltam R\$ 62,79/);
  const all = JSON.stringify(buildTips({ ...empty, ...data }, today, { hideBalance: true }))
    + JSON.stringify(answer('gastar', { ...empty, ...data }, today, { hideBalance: true }));
  assert.ok(!all.includes('37,21') && !all.includes('62,79'));
});

test('quanto posso gastar desconta as parcelas de 30 dias e as atrasadas', () => {
  const data = { ...empty, balance: { amount: 1000 }, installmentPlans: [plan({ firstDue: '2026-12-15' })] };
  assert.equal(nbsp(answer('gastar', data, day('2026-12-20')).title), 'R$ 800,00 livres');
  assert.equal(answer('gastar', { ...data, balance: { amount: 50 } }, day('2026-12-20')).title, 'Nada livre por enquanto');
  assert.equal(answer('gastar', empty, day('2026-12-20')).title, 'Ainda não sei o seu saldo');
});

test('mês no vermelho só com entrada registrada', () => {
  const out = [tx('2027-01-05', 500, 'Moradia')];
  assert.ok(!ids({ transactions: out }, day('2027-01-20')).includes('mes-no-vermelho'));
  assert.ok(ids({ transactions: [...out, tx('2027-01-02', 300, null, 'income')] }, day('2027-01-20')).includes('mes-no-vermelho'));
});

test('compara com o mês passado até o mesmo dia, e só com histórico completo', () => {
  const base = [tx('2027-01-02', 100, 'Lazer'), tx('2027-01-28', 900, 'Lazer'), tx('2027-02-03', 200, 'Lazer')];
  const m = monthNumbers(base, day('2027-02-10'));
  assert.equal(m.previous.spent, 100);
  assert.match(tip({ transactions: base }, 'categoria-subiu', day('2027-02-10')).title, /Lazer subiu 100%/);
  assert.equal(monthNumbers(base.slice(1), day('2027-02-10')).previous, null);
});

test('a categoria que subiu não ganha uma segunda dica', () => {
  const list = ids({ transactions: [tx('2027-01-02', 100, 'Lazer'), tx('2027-02-03', 200, 'Lazer')] }, day('2027-02-10'));
  assert.deepEqual(list, ['categoria-subiu']);
});

test('janeiro compara com dezembro do ano anterior', () => {
  const m = monthNumbers([tx('2026-12-01', 80, 'Lazer'), tx('2027-01-02', 10, 'Lazer')], day('2027-01-10'));
  assert.equal(m.previous.name, 'dezembro');
  assert.equal(m.previous.spent, 80);
});

test('metas: por mês, sem prazo, vencida e alcançada', () => {
  const g = (o) => ({ id: 1, name: 'Viagem', targetAmount: 1200, currentAmount: 0, deadline: null, ...o });
  const today = day('2027-01-10');
  assert.equal(goalStatus(g({ deadline: '2027-05-10' }), today).perMonth, 300);
  assert.equal(goalStatus(g({ deadline: '2027-01-20' }), today).perMonth, 1200);
  assert.equal(goalStatus(g(), today).perMonth, 100);
  assert.equal(goalStatus(g({ deadline: '2027-01-09' }), today).expired, true);
  assert.equal(goalStatus(g({ deadline: '2027-01-10' }), today).expired, undefined);
  assert.equal(goalStatus(g({ currentAmount: 1300 }), today).done, true);
});

test('urgente vem primeiro', () => {
  const list = buildTips({
    ...empty,
    goals: [{ id: 1, name: 'Viagem', targetAmount: 100, currentAmount: 100, deadline: null }],
    installmentPlans: [plan({ firstDue: '2027-01-01' })],
  }, day('2027-01-10'));
  assert.equal(list[0].level, 'urgente');
  assert.equal(list.at(-1).level, 'boa');
});

test('dica do dia muda de um dia para o outro e não fala de investimento', () => {
  assert.notEqual(habitOfTheDay(day('2027-01-10')), habitOfTheDay(day('2027-01-11')));
  assert.equal(habitOfTheDay(day('2027-01-10', 0)), habitOfTheDay(day('2027-01-10', 23)));
  assert.ok(!HABITS.some((h) => /invest|tesouro|ações|CDB|cripto/i.test(h)));
});
