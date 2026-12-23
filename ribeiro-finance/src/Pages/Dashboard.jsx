import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { MdAdd, MdDeleteOutline, MdEdit, MdRefresh, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { useTheme } from '../contexts/useTheme';
import { CHART_COLORS } from '../utils/chartColors';
import { formatCurrency, formatDate, getMonthName } from '../utils/formatters';
import './Dashboard.css';

const now = new Date();
const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(now);
const dayMonthTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
});

// Lembra se o saldo estava oculto, para continuar assim na próxima visita
const HIDE_KEY = 'ribeirofinance:ocultar-saldo';
function readHidden() {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

// Saldo: o da conta no Bradesco, lido pela última atualização. Não é editável.
function BalanceFigure({ balance }) {
  const [hidden, setHidden] = useState(readHidden);

  const toggleHidden = () => {
    setHidden((h) => {
      const next = !h;
      try {
        window.localStorage.setItem(HIDE_KEY, next ? '1' : '0');
      } catch {
        // sem localStorage (modo privado): só não lembra na próxima visita
      }
      return next;
    });
  };

  if (!balance) {
    return (
      <div className="dash-figure">
        <p className="dash-total dash-total--empty">R$ —</p>
        <p className="dash-sub">Clique em Atualizar para trazer o saldo do Bradesco.</p>
      </div>
    );
  }

  return (
    <div className="dash-figure">
      <div className="dash-balance-row">
        <p
          className={`dash-total ${hidden ? 'dash-total--hidden' : balance.amount < 0 ? 'money-out' : 'money-in'}`}
          aria-live="polite"
        >
          {hidden ? (
            <>
              <span aria-hidden="true">R$ ••••••</span>
              <span className="sr-only">Saldo oculto</span>
            </>
          ) : (
            formatCurrency(balance.amount)
          )}
        </p>
        <button
          type="button"
          className="balance-eye"
          onClick={toggleHidden}
          aria-pressed={hidden}
          aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
          title={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
        >
          {hidden ? <MdVisibilityOff /> : <MdVisibility />}
        </button>
      </div>
      <p className="dash-sub">saldo no Bradesco</p>
      <p className="dash-calc">Atualizado em {dayMonthTime.format(new Date(balance.setAt))}</p>
    </div>
  );
}

// Conexão que só recebe dados na coleta automática da Pluggy: não é um erro, é esperar
function AutoSyncNote({ nextAutoSyncAt, syncedAt }) {
  const readsOnly = 'O botão Atualizar só mostra o que ela já coletou.';
  if (!nextAutoSyncAt) return <p>A Pluggy atualiza esta conexão sozinha. {readsOnly}</p>;
  const when = dayMonthTime.format(new Date(nextAutoSyncAt));
  const late = syncedAt && new Date(nextAutoSyncAt) <= new Date(syncedAt);
  return (
    <p>
      {late
        ? `A coleta automática da Pluggy estava prevista para ${when} e ainda não chegou.`
        : `Próxima coleta automática prevista pela Pluggy: ${when}.`}{' '}
      {readsOnly}
    </p>
  );
}

// Uma conexão da Pluggy: de quando são os dados e, se for o caso, o que deu errado
function ConnectionStatus({ item, showCode, syncedAt }) {
  const autoOnly = item.refreshError?.autoOnly === true;
  const refusal = autoOnly ? null : item.refreshError;
  return (
    <li className="bank-connection">
      {showCode && (
        <p>
          <strong>Conexão {item.shortId}</strong>
          {item.inUse ? ' (em uso)' : ' (não usada)'}
          {item.lastUpdatedAt && ` · dados de ${dayMonthTime.format(new Date(item.lastUpdatedAt))}`}
        </p>
      )}
      {item.error && <p className="bank-error">{item.error}</p>}
      {autoOnly && <AutoSyncNote nextAutoSyncAt={item.nextAutoSyncAt} syncedAt={syncedAt} />}
      {refusal && (
        <>
          <p className="bank-error">Sem dados novos do banco. {refusal.reason}</p>
          <p className="bank-account-meta">
            Resposta da Pluggy: {[refusal.status > 0 && `erro ${refusal.status}`, refusal.code, refusal.detail]
              .filter(Boolean)
              .join(' · ') || 'nenhuma'}
          </p>
          {item.nextAutoSyncAt && (
            <p>
              Próxima coleta automática prevista pela Pluggy: {dayMonthTime.format(new Date(item.nextAutoSyncAt))}.
            </p>
          )}
        </>
      )}
    </li>
  );
}

// Passou bem das 24 horas desde a última coleta: a seguinte está atrasada
const LATE_AFTER_MS = 26 * 60 * 60 * 1000;

// Quando o app foi atualizado e de quando são os dados do banco. São horários
// diferentes: a Pluggy coleta primeiro, o app lê depois.
function UpdateTimes({ sync, collectedAt, waiting, late }) {
  return (
    <div className="bank-times">
      {sync?.appUpdatedAt && (
        <p>
          App atualizado em <strong>{dayMonthTime.format(new Date(sync.appUpdatedAt))}</strong>
          {sync.automatic ? ', automaticamente' : ', pelo botão'}
        </p>
      )}
      {collectedAt && <p>Dados coletados do banco em {dayMonthTime.format(new Date(collectedAt))}</p>}
      {waiting && <p>O banco ainda não enviou dados</p>}
      {late && <p>A coleta seguinte da Pluggy ainda não chegou.</p>}
      {sync?.lastFailureAt && (
        <p className="bank-error">
          A atualização {sync.failureAutomatic ? 'automática' : 'pelo botão'} de{' '}
          {dayMonthTime.format(new Date(sync.lastFailureAt))} não funcionou.
        </p>
      )}
    </div>
  );
}

// Contas do Bradesco (via Pluggy): saldo de cada conta e situação da coleta
function BankPanel({ bank, sync, error }) {
  if (!bank && !sync && !error) return null;

  const items = bank?.items ?? [];
  // O saldo da conta corrente já aparece lá em cima; aqui ficam só os cartões
  const accounts = (bank?.accounts ?? []).filter((a) => a.type === 'CREDIT');
  const summary = bank?.transactions;
  const updating = items.some((i) => i.status === 'UPDATING');
  // Só há o que dizer de uma conexão quando ela tem problema ou quando há mais de uma
  const manyConnections = items.length > 1 && items.every((i) => i.shortId);
  const connections = items.filter((i) => manyConnections || i.error || i.refreshError);
  // A data é a dos dados que estão na tela, não a de uma conexão que não é usada
  const inUse = items.filter((i) => i.inUse);
  const lastCollected = (inUse.length > 0 ? inUse : items)
    .map((i) => i.lastUpdatedAt)
    .filter(Boolean)
    .sort()
    .pop();
  const collectedAt = lastCollected ?? sync?.bankCollectedAt;
  // Depois de tocar em Atualizar, quem avisa do atraso é a própria conexão, logo abaixo
  const late = !bank && Boolean(collectedAt) && now - new Date(collectedAt) > LATE_AFTER_MS;

  return (
    <section className="panel bank-panel" aria-labelledby="bank-title">
      <div className="dash-split-head">
        <h2 id="bank-title" className="panel-title">Bradesco</h2>
        <UpdateTimes
          sync={sync}
          collectedAt={collectedAt}
          waiting={Boolean(bank) && !collectedAt}
          late={late}
        />
      </div>

      {error && <p className="bank-error" role="alert">{error}</p>}

      {accounts.length > 0 && (
        <ul className="bank-accounts">
          {accounts.map((a) => (
            <li key={a.id} className="bank-account">
              <span className="bank-account-name">
                {a.name}
                <span className="bank-account-meta">
                  {a.type === 'CREDIT' ? 'Cartão de crédito' : 'Conta'}
                  {a.number ? ` · ${a.number}` : ''}
                </span>
              </span>
              <span className="bank-account-value">
                {a.type === 'CREDIT' ? (
                  <>
                    <span className="money-out">{formatCurrency(a.balance ?? 0)}</span>
                    <span className="bank-account-meta">
                      fatura atual
                      {a.availableCreditLimit != null
                        ? ` · ${formatCurrency(a.availableCreditLimit)} de limite livre`
                        : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={(a.balance ?? 0) < 0 ? 'money-out' : 'money-in'}>
                      {formatCurrency(a.balance ?? 0)}
                    </span>
                    <span className="bank-account-meta">saldo no banco</span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {bank && (
        <div className="bank-status" aria-live="polite">
          {summary && (
            <p>
              {summary.inserted === 0
                ? 'Nenhuma transação nova.'
                : `${summary.inserted} ${summary.inserted === 1 ? 'transação nova' : 'transações novas'}.`}
              {summary.updated > 0 && ` ${summary.updated} já existiam e foram conferidas.`}
              {summary.recategorized > 0 &&
                ` ${summary.recategorized} ${summary.recategorized === 1 ? 'ganhou categoria' : 'ganharam categoria'}.`}
              {summary.skippedBillPayments > 0 &&
                ` ${summary.skippedBillPayments} ${summary.skippedBillPayments === 1 ? 'pagamento' : 'pagamentos'} de fatura ignorados para não contar em dobro.`}
            </p>
          )}
          {bank.duplicateAccountsSkipped > 0 && (
            <p>
              {bank.duplicateAccountsSkipped === 1
                ? 'Uma conta aparece em duas conexões e foi lida só uma vez.'
                : `${bank.duplicateAccountsSkipped} contas aparecem em mais de uma conexão e foram lidas só uma vez.`}
            </p>
          )}
          {updating && (
            <p>O Bradesco está enviando dados novos. Clique em Atualizar de novo em alguns minutos.</p>
          )}
          {connections.length > 0 && (
            <ul className="bank-connections">
              {connections.map((i) => (
                <ConnectionStatus key={i.id} item={i} showCode={manyConnections} syncedAt={bank.syncedAt} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      <div className="chart-tooltip-value">{formatCurrency(payload[0].value)}</div>
    </div>
  );
}

export default function Dashboard() {
  const {
    transactions,
    getTotalExpenses,
    getMonthSummary,
    getUniqueCategories,
    getTransactionCount,
    getCategoryTotals,
    getMonthlyTotals,
    getCategoryColor,
    removeTransaction,
    balance,
    bank,
    bankSync,
    syncBank,
  } = useFinance();
  const { theme } = useTheme();
  const chart = CHART_COLORS[theme];

  const [confirmingId, setConfirmingId] = useState(null); // lançamento pedindo confirmação
  const [deletingId, setDeletingId] = useState(null);     // lançamento sendo apagado agora
  const [deleteError, setDeleteError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');

  const handleSync = async () => {
    setSyncing(true);
    setSyncError('');
    try {
      await syncBank();
    } catch (err) {
      console.error('Erro ao atualizar dados do banco:', err);
      setSyncError(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const totalExpenses = getTotalExpenses();
  const month = getMonthSummary();
  const uniqueCategories = getUniqueCategories();
  const transactionCount = getTransactionCount();
  const categoryTotals = getCategoryTotals();
  const monthlyTotals = getMonthlyTotals();

  // Lançamentos do mais novo para o mais antigo
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions]);

  // Aqui fica só uma prévia com os 5 últimos; a lista completa está em /lancamentos
  const recentTransactions = sortedTransactions.slice(0, 5);

  const handleDelete = async (id) => {
    setDeletingId(id);
    setDeleteError('');
    try {
      await removeTransaction(id);
      setConfirmingId(null);
    } catch (err) {
      console.error('Erro ao apagar lançamento:', err);
      setDeleteError('Não foi possível apagar o lançamento. Tente de novo.');
    } finally {
      setDeletingId(null);
    }
  };

  // Distribuição por categoria, da maior para a menor
  const split = useMemo(() => {
    const sorted = [...categoryTotals].sort((a, b) => b.value - a.value);
    const sum = sorted.reduce((acc, c) => acc + c.value, 0);
    return sorted.map((c) => ({
      ...c,
      color: getCategoryColor(c.name),
      share: sum > 0 ? (c.value / sum) * 100 : 0,
    }));
  }, [categoryTotals, getCategoryColor]);

  // Dados formatados para gráfico de barras
  const barData = useMemo(() => {
    return monthlyTotals.map((item) => {
      const [, monthStr] = item.month.split('-');
      return {
        name: getMonthName(parseInt(monthStr, 10) - 1),
        total: item.total,
        current: item.month === currentMonthKey,
      };
    });
  }, [monthlyTotals]);

  return (
    <div className="dash">
      {/* Abertura: quanto você tem e quanto gastou no mês */}
      <header className="dash-hero">
        <div className="dash-hero-main">
          <h1 className="dash-month">{monthTitle}</h1>
          <div className="dash-figures">
            <BalanceFigure balance={balance} />

            <div className="dash-figure dash-figure--spent">
              <p className={`dash-total ${totalExpenses > 0 ? 'money-out' : ''}`}>{formatCurrency(totalExpenses)}</p>
              <p className="dash-sub">
                {transactionCount === 0
                  ? 'Nenhum gasto registrado neste mês.'
                  : `gastos em ${transactionCount} ${transactionCount === 1 ? 'lançamento' : 'lançamentos'} neste mês`}
              </p>
            </div>
          </div>
        </div>
        <div className="dash-actions">
          <button
            type="button"
            className="btn btn-ghost dash-cta"
            onClick={handleSync}
            disabled={syncing}
            aria-busy={syncing}
            title="Buscar contas, saldos e transações do Bradesco"
          >
            <MdRefresh className={syncing ? 'spin' : undefined} />
            {syncing ? 'Atualizando…' : 'Atualizar'}
          </button>
          <Link to="/adicionar" className="btn btn-primary dash-cta">
            <MdAdd /> Adicionar gasto
          </Link>
        </div>
      </header>

      {/* Resumo do mês: entrou − saiu = sobrou */}
      <section className="panel month-summary" aria-labelledby="month-summary-title">
        <h2 id="month-summary-title" className="panel-title">Resumo de {monthTitle}</h2>
        {month.count > 0 ? (
          <dl className="month-summary-grid">
            <div>
              <dt>Entrou</dt>
              <dd className="money-in">{formatCurrency(month.income)}</dd>
            </div>
            <div>
              <dt>Saiu</dt>
              <dd className="money-out">{formatCurrency(month.expenses)}</dd>
            </div>
            <div className="month-summary-left">
              <dt>{month.left >= 0 ? 'Sobrou' : 'Faltou'}</dt>
              <dd className={month.left >= 0 ? 'money-in' : 'money-out'}>
                {formatCurrency(Math.abs(month.left))}
              </dd>
            </div>
          </dl>
        ) : (
          <div className="empty">Nenhuma transação neste mês. Clique em Atualizar para trazer as do banco.</div>
        )}
      </section>

      <BankPanel bank={bank} sync={bankSync} error={syncError} />

      {/* Para onde foi o dinheiro */}
      <section className="panel dash-split" aria-labelledby="split-title">
        <div className="dash-split-head">
          <h2 id="split-title" className="panel-title">Para onde foi o dinheiro</h2>
          <p className="panel-note">
            {uniqueCategories} {uniqueCategories === 1 ? 'categoria' : 'categorias'}, todo o período
          </p>
        </div>

        {split.length > 0 ? (
          <>
            <div className="split-bar" role="img" aria-label="Distribuição dos gastos por categoria">
              {split.map((c) => (
                <span
                  key={c.name}
                  className="split-seg"
                  style={{ flexGrow: c.value, background: c.color }}
                  title={`${c.name}: ${formatCurrency(c.value)}`}
                />
              ))}
            </div>
            <ul className="split-legend">
              {split.map((c) => (
                <li key={c.name} className="split-item">
                  <span className="split-dot" style={{ background: c.color }} />
                  <span className="split-name">{c.name}</span>
                  <span className="split-share">{c.share.toFixed(0)}%</span>
                  <span className="split-value">{formatCurrency(c.value)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="empty">
            Os gastos aparecem aqui por categoria. <Link to="/adicionar">Adicione o primeiro gasto</Link>
          </div>
        )}
      </section>

      <div className="dash-grid">
        {/* Evolução mensal */}
        <section className="panel" aria-labelledby="month-title">
          <h2 id="month-title" className="panel-title">Evolução mensal</h2>
          <p className="panel-note">Total gasto por mês. O mês atual aparece em verde forte.</p>
          {barData.length > 0 ? (
            <div className="dash-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={chart.grid} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: chart.tick, fontSize: 12 }}
                    axisLine={{ stroke: chart.axis }}
                    tickLine={false}
                  />
                  <YAxis
                    width={56}
                    tick={{ fill: chart.tick, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => v.toLocaleString('pt-BR')}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: chart.cursor }} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={44} name="Total" isAnimationActive={false}>
                    {barData.map((d) => (
                      <Cell key={d.name} fill={d.current ? chart.barCurrent : chart.barOther} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty">O gráfico aparece quando houver gastos registrados.</div>
          )}
        </section>

        {/* Últimos lançamentos: folha pautada */}
        <section className="panel dash-ledger" aria-labelledby="ledger-title">
          <div className="ledger-head">
            <h2 id="ledger-title" className="panel-title">Últimos lançamentos</h2>
            {recentTransactions.length > 0 && (
              <span className="panel-note ledger-count">
                {recentTransactions.length} de {transactions.length}
              </span>
            )}
          </div>

          {recentTransactions.length > 0 ? (
            <ol className="ledger">
              {recentTransactions.map((t) => (
                <li key={t.id} className="ledger-row">
                  <span className="ledger-date">{formatDate(t.date).slice(0, 5)}</span>
                  <span className="ledger-desc">
                    <span className="ledger-text">{t.description}</span>
                    <span className="ledger-cat">
                      <span className="split-dot" style={{ background: getCategoryColor(t.category) }} />
                      {t.category}
                      {t.source === 'pluggy' && <span className="ledger-tag">Bradesco</span>}
                      {t.status === 'PENDING' && <span className="ledger-tag ledger-tag--pending">pendente</span>}
                    </span>
                  </span>
                  <span className={`ledger-amount ${t.type === 'income' ? 'money-in' : 'money-out'}`}>
                    {t.type === 'income' ? '+' : '−'}{formatCurrency(Math.abs(t.amount))}
                  </span>
                  {confirmingId === t.id ? (
                    <span className="ledger-confirm">
                      <button
                        type="button"
                        className="ledger-confirm-yes"
                        onClick={() => handleDelete(t.id)}
                        disabled={deletingId === t.id}
                      >
                        {deletingId === t.id ? 'Apagando…' : 'Apagar'}
                      </button>
                      <button
                        type="button"
                        className="ledger-confirm-no"
                        onClick={() => setConfirmingId(null)}
                        disabled={deletingId === t.id}
                      >
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <span className="ledger-actions">
                      <Link
                        to={`/editar/${t.id}`}
                        className="ledger-action ledger-action--edit"
                        aria-label={`Editar lançamento: ${t.description}`}
                        title="Editar lançamento"
                      >
                        <MdEdit />
                      </Link>
                      <button
                        type="button"
                        className="ledger-action ledger-action--delete"
                        onClick={() => {
                          setConfirmingId(t.id);
                          setDeleteError('');
                        }}
                        aria-label={`Apagar lançamento: ${t.description}`}
                        title="Apagar lançamento"
                      >
                        <MdDeleteOutline />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty">
              Nenhum lançamento ainda. <Link to="/adicionar">Adicionar gasto</Link>
            </div>
          )}

          {deleteError && (
            <p className="ledger-error" role="alert">{deleteError}</p>
          )}

          {transactions.length > 0 && (
            <Link to="/lancamentos" className="btn btn-ghost ledger-toggle">
              Ver todos os {transactions.length} lançamentos
            </Link>
          )}
        </section>
      </div>
    </div>
  );
}
