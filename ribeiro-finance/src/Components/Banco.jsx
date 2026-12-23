// Bradesco (via Pluggy) na Visão geral: o que a última atualização trouxe,
// os problemas da conexão e o cartão de crédito.
import { MdContactless } from 'react-icons/md';
import { formatCurrency } from '../utils/formatters';

const dayMonthTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
});
const when = (iso) => dayMonthTime.format(new Date(iso));

// Passou bem das 24 horas desde a última coleta: a seguinte está atrasada
const LATE_AFTER_MS = 26 * 60 * 60 * 1000;

// A data é a dos dados que estão na tela, não a de uma conexão que não é usada
function collectedAt(bank, sync) {
  const items = bank?.items ?? [];
  const inUse = items.filter((i) => i.inUse);
  const last = (inUse.length > 0 ? inUse : items)
    .map((i) => i.lastUpdatedAt)
    .filter(Boolean)
    .sort()
    .pop();
  return last ?? sync?.bankCollectedAt;
}

// Quando o app foi atualizado e de quando são os dados do banco. São horários
// diferentes: a Pluggy coleta primeiro, o app lê depois.
export function UpdateTimes({ bank, sync }) {
  const collected = collectedAt(bank, sync);
  if (!sync?.appUpdatedAt && !collected) return null;
  return (
    <p className="vg-stamp">
      {sync?.appUpdatedAt && (
        <span>App atualizado em {when(sync.appUpdatedAt)}{sync.automatic ? ', automaticamente' : ', pelo botão'}. </span>
      )}
      {collected && <span>Dados do Bradesco de {when(collected)}.</span>}
    </p>
  );
}

// Conexão que só recebe dados na coleta automática da Pluggy: não é um erro, é esperar
function AutoSyncNote({ nextAutoSyncAt, syncedAt }) {
  const readsOnly = 'O botão Atualizar só mostra o que ela já coletou.';
  if (!nextAutoSyncAt) return <p>A Pluggy atualiza esta conexão sozinha. {readsOnly}</p>;
  const late = syncedAt && new Date(nextAutoSyncAt) <= new Date(syncedAt);
  return (
    <p>
      {late
        ? `A coleta automática da Pluggy estava prevista para ${when(nextAutoSyncAt)} e ainda não chegou.`
        : `Próxima coleta automática prevista pela Pluggy: ${when(nextAutoSyncAt)}.`}{' '}
      {readsOnly}
    </p>
  );
}

// Uma conexão da Pluggy: de quando são os dados e, se for o caso, o que deu errado
function ConnectionStatus({ item, showCode, syncedAt }) {
  const autoOnly = item.refreshError?.autoOnly === true;
  const refusal = autoOnly ? null : item.refreshError;
  return (
    <li>
      {showCode && (
        <p>
          <strong>Conexão {item.shortId}</strong>
          {item.inUse ? ' (em uso)' : ' (não usada)'}
          {item.lastUpdatedAt && `, dados de ${when(item.lastUpdatedAt)}`}
        </p>
      )}
      {item.error && <p className="bank-error">{item.error}</p>}
      {autoOnly && <AutoSyncNote nextAutoSyncAt={item.nextAutoSyncAt} syncedAt={syncedAt} />}
      {refusal && (
        <>
          <p className="bank-error">Sem dados novos do banco. {refusal.reason}</p>
          <p>
            Resposta da Pluggy: {[refusal.status > 0 && `erro ${refusal.status}`, refusal.code, refusal.detail]
              .filter(Boolean)
              .join(' · ') || 'nenhuma'}
          </p>
          {item.nextAutoSyncAt && (
            <p>Próxima coleta automática prevista pela Pluggy: {when(item.nextAutoSyncAt)}.</p>
          )}
        </>
      )}
    </li>
  );
}

// O que o botão Atualizar trouxe
function SyncSummary({ summary }) {
  const { inserted, updated, recategorized, skippedBillPayments } = summary;
  return (
    <p>
      {inserted === 0
        ? 'Nenhuma transação nova.'
        : `${inserted} ${inserted === 1 ? 'transação nova' : 'transações novas'}.`}
      {updated > 0 && ` ${updated} já existiam e foram conferidas.`}
      {recategorized > 0 && ` ${recategorized} ${recategorized === 1 ? 'ganhou categoria' : 'ganharam categoria'}.`}
      {skippedBillPayments > 0 &&
        ` ${skippedBillPayments} ${skippedBillPayments === 1 ? 'pagamento de fatura ignorado' : 'pagamentos de fatura ignorados'} para não contar em dobro.`}
    </p>
  );
}

// Faixa de avisos: só aparece quando há algo a dizer
export function BankNotice({ bank, sync, error, now }) {
  const items = bank?.items ?? [];
  const collected = collectedAt(bank, sync);
  // Só há o que dizer de uma conexão quando ela tem problema ou quando há mais de uma
  const manyConnections = items.length > 1 && items.every((i) => i.shortId);
  const connections = items.filter((i) => manyConnections || i.error || i.refreshError);
  // Depois de tocar em Atualizar, quem avisa do atraso é a própria conexão
  const late = !bank && Boolean(collected) && now - new Date(collected) > LATE_AFTER_MS;
  const failed = sync?.lastFailureAt;
  const quiet = !bank && !error && !late && !failed;

  return (
    <div className={quiet ? 'sr-only' : 'panel vg-notice'} aria-live="polite">
      {error && <p className="bank-error" role="alert">{error}</p>}
      {failed && (
        <p className="bank-error">
          A atualização {sync.failureAutomatic ? 'automática' : 'pelo botão'} de {when(failed)} não funcionou.
        </p>
      )}
      {late && <p>A coleta seguinte da Pluggy ainda não chegou.</p>}
      {bank && (
        <>
          {!collected && <p>O banco ainda não enviou dados.</p>}
          {bank.transactions && <SyncSummary summary={bank.transactions} />}
          {bank.duplicateAccountsSkipped > 0 && (
            <p>
              {bank.duplicateAccountsSkipped === 1
                ? 'Uma conta aparece em duas conexões e foi lida só uma vez.'
                : `${bank.duplicateAccountsSkipped} contas aparecem em mais de uma conexão e foram lidas só uma vez.`}
            </p>
          )}
          {items.some((i) => i.status === 'UPDATING') && (
            <p>O Bradesco está enviando dados novos. Clique em Atualizar de novo em alguns minutos.</p>
          )}
          {connections.length > 0 && (
            <ul>
              {connections.map((i) => (
                <ConnectionStatus key={i.id} item={i} showCode={manyConnections} syncedAt={bank.syncedAt} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function CreditCard({ account }) {
  const { name, number, balance, creditLimit, availableCreditLimit: free } = account;
  const hasLimit = creditLimit > 0 && free != null;
  const used = hasLimit ? Math.max(0, Math.min(100, ((creditLimit - free) / creditLimit) * 100)) : 0;
  return (
    <li>
      <div className="vg-card">
        <p className="vg-card-top">
          <span>{name}</span>
          <MdContactless aria-hidden="true" />
        </p>
        <p className="vg-card-bill">
          <span>Fatura atual</span>
          <strong>{formatCurrency(balance ?? 0)}</strong>
        </p>
        <p className="vg-card-number">{number || 'Cartão de crédito'}</p>
      </div>
      {free != null && (
        <div className="vg-limit">
          {hasLimit && (
            <span className="vg-limit-bar" role="img" aria-label={`${Math.round(used)}% do limite usado`}>
              <span style={{ width: `${used}%` }} />
            </span>
          )}
          <p>
            <strong>{formatCurrency(free)}</strong> de limite livre
            {hasLimit && `, de ${formatCurrency(creditLimit)}`}
          </p>
        </div>
      )}
    </li>
  );
}

// Cartões de crédito do Bradesco. Fatura e limite só vêm na resposta do
// botão Atualizar: não ficam guardados no app.
export function BankCards({ bank }) {
  const cards = (bank?.accounts ?? []).filter((a) => a.type === 'CREDIT');
  if (cards.length === 0) {
    return (
      <div className="vg-card vg-card--empty">
        <p>
          {bank
            ? 'O Bradesco não enviou nenhum cartão de crédito nesta atualização.'
            : 'Toque em Atualizar para ver a fatura e o limite do cartão.'}
        </p>
      </div>
    );
  }
  return (
    <ul className="vg-cards">
      {cards.map((a) => <CreditCard key={a.id} account={a} />)}
    </ul>
  );
}
