// Testes com dados inventados. Rodar: node --test supabase/functions/pluggy-sync/automatica.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasNewCollection, latestCollection, syncRecord } from './automatica.ts';

const at = (iso: string | null, status = 'UPDATED') => ({ lastUpdatedAt: iso, status });

test('só atualiza quando a coleta é mais nova que a última lida', () => {
  const read = '2026-12-10T21:33:00.000Z';
  assert.equal(hasNewCollection([at(read)], read), false);
  assert.equal(hasNewCollection([at('2026-12-11T21:58:00.000Z')], read), true);
  assert.equal(hasNewCollection([at('2026-12-09T21:00:00.000Z')], read), false);
});
test('o mesmo instante escrito de outro jeito (como o Postgres devolve) não é coleta nova', () => {
  assert.equal(hasNewCollection([at('2026-12-10T21:33:00.000Z')], '2026-12-10T21:33:00+00:00'), false);
});
test('primeira vez: qualquer coleta serve, mas sem coleta nenhuma não há o que ler', () => {
  assert.equal(hasNewCollection([at('2026-12-10T21:33:00.000Z')], null), true);
  assert.equal(hasNewCollection([at(null)], undefined), false);
});
test('coleta em andamento: espera terminar', () => {
  assert.equal(hasNewCollection([at('2026-12-11T21:58:00.000Z', 'UPDATING')], null), false);
});
test('vale a coleta mais recente entre as conexões', () => {
  assert.equal(latestCollection([at('2026-12-10T10:00:00Z'), at(null), at('2026-12-10T12:00:00Z')]), '2026-12-10T12:00:00Z');
  assert.equal(latestCollection([]), null);
});
test('falha não mexe no horário da última atualização que deu certo', () => {
  const now = '2026-12-11T22:07:00.000Z';
  assert.deepEqual(syncRecord('u1', 'auto', false, null, now), {
    user_id: 'u1', last_failure_at: now, last_failure_by: 'auto',
  });
  const ok = syncRecord('u1', 'manual', true, '2026-12-11T21:58:00.000Z', now);
  assert.equal(ok.app_updated_at, now);
  assert.equal(ok.bank_collected_at, '2026-12-11T21:58:00.000Z');
  assert.equal(ok.last_failure_at, null);
});
