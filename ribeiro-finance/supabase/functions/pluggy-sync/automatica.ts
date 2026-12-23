// =====================================================================
// Atualização automática: quando vale a pena ler o banco e o que anotar
//
// A Pluggy coleta esta conexão uma vez por dia, mas o horário escorrega: a
// coleta seguinte conta 24 horas a partir do fim da anterior, e pode atrasar.
// Por isso o app não tem hora marcada: ele confere se chegou coleta nova e só
// então atualiza.
// =====================================================================

export type SyncOrigin = 'auto' | 'manual';

// Horário da coleta mais recente entre as conexões (null = nenhuma ainda)
export function latestCollection(items: any[]): string | null {
  let latest: string | null = null;
  for (const { lastUpdatedAt } of items) {
    if (!lastUpdatedAt) continue;
    if (!latest || Date.parse(lastUpdatedAt) > Date.parse(latest)) latest = lastUpdatedAt;
  }
  return latest;
}

// Chegou coleta que o app ainda não leu? Com uma em andamento, espera ela
// terminar: a próxima conferência pega os dados completos.
export function hasNewCollection(items: any[], alreadyRead: string | null | undefined): boolean {
  if (items.some((i) => i.status === 'UPDATING')) return false;
  const latest = latestCollection(items);
  if (!latest) return false;
  return !alreadyRead || Date.parse(latest) > Date.parse(alreadyRead);
}

// O que gravar em bank_sync. Numa falha, os campos da última atualização que
// deu certo não vão no envio, então continuam como estavam: uma tentativa que
// falhou nunca aparece no app como "atualizado".
export function syncRecord(userId: string, origin: SyncOrigin, ok: boolean, collectedAt: string | null, at: string) {
  if (!ok) return { user_id: userId, last_failure_at: at, last_failure_by: origin };
  return {
    user_id: userId,
    app_updated_at: at,
    updated_by: origin,
    bank_collected_at: collectedAt,
    last_failure_at: null,
    last_failure_by: null,
  };
}
