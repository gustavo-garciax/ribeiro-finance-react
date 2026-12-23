// Testes com dados inventados. Rodar: node --test supabase/functions/pluggy-sync/conciliar.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchMovedTransactions } from './conciliar.ts';
import { itemProblem, toRefusal } from './recusa.ts';

const row = (external_id: string, over = {}) => ({
  external_id, date: '2026-12-10', amount: 10, type: 'expense', description: 'COMPRA - LOJA A',
  account_name: 'Conta', match_key: 'loja a', status: 'POSTED', category: 'Lazer', ...over,
});
const ids = (saved: any[], incoming: any[]) =>
  [...matchMovedTransactions(saved, incoming)].map(([n, s]) => `${s.external_id}>${n}`).sort();

test('mesma conexão: nada muda', () => {
  assert.deepEqual(ids([row('a1')], [row('a1'), row('a2')]), []);
});
test('outra conexão: a linha salva muda de ID, mesmo com o valor em texto', () => {
  assert.deepEqual(ids([row('a1', { amount: '10.00' })], [row('b1')]), ['a1>b1']);
});
test('duas compras iguais no mesmo dia continuam duas, e a terceira é nova', () => {
  assert.deepEqual(ids([row('a1'), row('a2')], [row('b1'), row('b2'), row('b3')]), ['a1>b1', 'a2>b2']);
});
test('valor, tipo ou conta diferente não é a mesma transação', () => {
  const saved = [row('a1'), row('x', { account_name: 'Poupança', amount: 99 })];
  for (const over of [{ amount: 11 }, { type: 'income' }, { account_name: 'Poupança' }]) {
    assert.deepEqual(ids(saved, [row('b1', over), row('k', { amount: 1 })]), []);
  }
});
test('compra repetida todo dia: a de hoje entra como nova', () => {
  const day = (id: string, d: number) => row(id, { date: `2026-12-${d}` });
  assert.deepEqual(ids([day('a20', 20), day('a21', 21)], [day('b20', 20), day('b21', 21), day('b22', 22)]), ['a20>b20', 'a21>b21']);
});
test('pendente que foi lançada com outro texto e outro dia', () => {
  const saved = [row('a1', { status: 'PENDING', description: 'COMPRA - DOCTO: 1', match_key: null })];
  assert.deepEqual(ids(saved, [row('b1', { date: '2026-12-12' })]), ['a1>b1']);
  assert.deepEqual(ids(saved, [row('b1', { date: '2026-12-20' })]), []);
  const pending = row('b1', { status: 'PENDING', description: 'COMPRA - DOCTO: 1', match_key: null, date: '2026-12-09' });
  assert.deepEqual(ids([row('a1')], [pending]), ['a1>b1']);
});
test('conta com nome diferente: só liga com coincidências suficientes', () => {
  const list = (p: string, name: string) => [1, 2, 3].map((n) => row(`${p}${n}`, { amount: n, account_name: name }));
  assert.deepEqual(ids(list('a', 'Conta'), list('b', 'Conta Fácil')), ['a1>b1', 'a2>b2', 'a3>b3']);
  assert.deepEqual(ids(list('a', 'Conta'), list('b', 'Outra').slice(0, 1)), []);
});
test('motivo da recusa: frase em português, código junto e sem ID de conexão', () => {
  const r = toRefusal(403, { code: 'CODIGO_INVENTADO', message: 'Item 00000000-0000-4000-8000-000000000001\n refused' });
  assert.match(r.reason, /não autorizou/);
  assert.equal(r.code, 'CODIGO_INVENTADO');
  assert.equal(r.detail, 'Item … refused');
  assert.match(toRefusal(418, null).reason, /recusou/);
  assert.match(toRefusal(0, null).reason, /Não houve resposta/);
});
test('MeuPluggy: a recusa conhecida vira aviso, e as outras continuam recusas', () => {
  const known = toRefusal(400, { code: 400, message: "MeuPluggy item can't be updated" });
  assert.equal(known.autoOnly, true);
  assert.match(known.reason, /coleta automática/);
  assert.equal(toRefusal(400, { code: 400, message: 'MeuPluggy item cant be updated' }).autoOnly, true);
  assert.equal(toRefusal(403, { message: 'MeuPluggy item cant be updated' }).autoOnly, false);
  assert.equal(toRefusal(400, { code: 400, message: 'Invalid parameters' }).autoOnly, false);
  assert.equal(toRefusal(400, null).autoOnly, false);
});
test('problema da conexão: código conhecido, desconhecido e nenhum', () => {
  assert.match(itemProblem({ status: 'LOGIN_ERROR', error: { code: 'ACCOUNT_LOCKED' } })!, /bloqueado/);
  assert.match(itemProblem({ status: 'UPDATED', error: { code: 'NOVO' } })!, /\(NOVO\)/);
  assert.equal(itemProblem({ status: 'UPDATED', error: null }), null);
});
