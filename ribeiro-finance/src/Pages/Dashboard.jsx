import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { MdAdd, MdDeleteOutline, MdEdit, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { useTheme } from '../contexts/useTheme';
import { CHART_COLORS } from '../utils/chartColors';
import { formatCurrency, formatDate, getMonthName } from '../utils/formatters';
import './Dashboard.css';

const now = new Date();
const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(now);
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

// Lembra se o saldo estava oculto, para continuar assim na próxima visita
const HIDE_KEY = 'ribeirofinance:ocultar-saldo';
function readHidden() {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

// Saldo: mostra o valor, explica a conta e deixa somar ou corrigir
function BalanceFigure({ info, onSave }) {
  const [mode, setMode] = useState(null); // 'add' | 'set' | null
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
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

  const open = (nextMode) => {
    setMode(nextMode);
    setError('');
    setValue(nextMode === 'set' && info ? info.current.toFixed(2) : '');
  };

  const amount = parseFloat(value);
  const isValid = value !== '' && !isNaN(amount) && (mode === 'set' ? amount >= 0 : amount > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValid) return;
    setSaving(true);
    setError('');
    try {
      const next = mode === 'add' ? (info?.current ?? 0) + amount : amount;
      await onSave(Math.round(next * 100) / 100);
      setMode(null);
    } catch (err) {
      console.error('Erro ao salvar saldo:', err);
      setError('Não foi possível salvar o saldo. Confira sua conexão e tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  let calc = null;
  if (info) {
    const since = dayMonth.format(new Date(info.setAt));
    const moves = [];
    if (info.received > 0) moves.push(`entraram ${formatCurrency(info.received)}`);
    if (info.spent > 0) moves.push(`saíram ${formatCurrency(info.spent)} em gastos`);
    calc = moves.length > 0
      ? `Você tinha ${formatCurrency(info.base)} em ${since}. Desde então, ${moves.join(' e ')}.`
      : `Atualizado em ${since}. Os próximos gastos saem daqui.`;
  }

  return (
    <div className="dash-figure">
      {info ? (
        <div className="dash-balance-row">
          <p
            className={`dash-total ${hidden ? 'dash-total--hidden' : info.current < 0 ? 'money-out' : 'money-in'}`}
            aria-live="polite"
          >
            {hidden ? (
              <>
                <span aria-hidden="true">R$ ••••••</span>
                <span className="sr-only">Saldo oculto</span>
              </>
            ) : (
              formatCurrency(info.current)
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
      ) : (
        <p className="dash-total dash-total--empty">R$ —</p>
      )}
      <p className="dash-sub">{info ? 'disponível agora' : 'Quanto dinheiro você tem hoje?'}</p>
      {calc && !hidden && <p className="dash-calc">{calc}</p>}

      {mode ? (
        <form className="balance-form" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="balance-amount">
            {mode === 'add' ? 'Quanto entrou?' : 'Quanto você tem agora?'}
          </label>
          <div className="balance-form-row">
            <div className="balance-input">
              <span aria-hidden="true">R$</span>
              <input
                id="balance-amount"
                type="number"
                inputMode="decimal"
                min={mode === 'add' ? '0.01' : '0'}
                step="0.01"
                placeholder="0,00"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoFocus
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!isValid || saving}>
              {saving ? 'Salvando…' : mode === 'add' ? 'Somar ao saldo' : 'Salvar saldo'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode(null)} disabled={saving}>
              Cancelar
            </button>
          </div>
          {error && <p className="balance-error" role="alert">{error}</p>}
        </form>
      ) : (
        <div className="balance-actions">
          {info ? (
            <>
              <button type="button" className="balance-action" onClick={() => open('add')}>
                <MdAdd /> Adicionar dinheiro
              </button>
              <button type="button" className="balance-action" onClick={() => open('set')}>
                <MdEdit /> Corrigir saldo
              </button>
            </>
          ) : (
            <button type="button" className="balance-action" onClick={() => open('set')}>
              <MdEdit /> Informar saldo
            </button>
          )}
        </div>
      )}
    </div>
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
    getUniqueCategories,
    getTransactionCount,
    getCategoryTotals,
    getMonthlyTotals,
    getCategoryColor,
    removeTransaction,
    getCurrentBalance,
    setBalance,
  } = useFinance();
  const { theme } = useTheme();
  const chart = CHART_COLORS[theme];

  const [showAll, setShowAll] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null); // lançamento pedindo confirmação
  const [deletingId, setDeletingId] = useState(null);     // lançamento sendo apagado agora
  const [deleteError, setDeleteError] = useState('');

  const totalExpenses = getTotalExpenses();
  const balanceInfo = getCurrentBalance();
  const uniqueCategories = getUniqueCategories();
  const transactionCount = getTransactionCount();
  const categoryTotals = getCategoryTotals();
  const monthlyTotals = getMonthlyTotals();

  // Lançamentos do mais novo para o mais antigo
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions]);

  // Por padrão mostra só os 5 últimos; "Ver todos" mostra a lista inteira
  const recentTransactions = showAll ? sortedTransactions : sortedTransactions.slice(0, 5);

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
            <BalanceFigure info={balanceInfo} onSave={setBalance} />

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
        <Link to="/adicionar" className="btn btn-primary dash-cta">
          <MdAdd /> Adicionar gasto
        </Link>
      </header>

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
                    </span>
                  </span>
                  <span className="ledger-amount money-out">
                    −{formatCurrency(Math.abs(t.amount))}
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

          {transactions.length > 5 && (
            <button
              type="button"
              className="btn btn-ghost ledger-toggle"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Mostrar só os 5 últimos' : `Ver todos os ${transactions.length} lançamentos`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
