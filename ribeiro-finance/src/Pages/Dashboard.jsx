import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { MdAdd, MdDeleteOutline, MdEdit } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { formatCurrency, formatDate, getMonthName } from '../utils/formatters';
import './Dashboard.css';

const now = new Date();
const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(now);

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
  } = useFinance();

  const [showAll, setShowAll] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null); // lançamento pedindo confirmação
  const [deletingId, setDeletingId] = useState(null);     // lançamento sendo apagado agora
  const [deleteError, setDeleteError] = useState('');

  const totalExpenses = getTotalExpenses();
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
      {/* Abertura: o total do mês */}
      <header className="dash-hero">
        <div>
          <h1 className="dash-month">{monthTitle}</h1>
          <p className={`dash-total ${totalExpenses > 0 ? 'money-out' : ''}`}>{formatCurrency(totalExpenses)}</p>
          <p className="dash-sub">
            {transactionCount === 0
              ? 'Nenhum gasto registrado neste mês.'
              : `gastos em ${transactionCount} ${transactionCount === 1 ? 'lançamento' : 'lançamentos'} neste mês`}
          </p>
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
                  <CartesianGrid vertical={false} stroke="#d3ecdd" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#5f7d6d', fontSize: 12 }}
                    axisLine={{ stroke: '#a7d7ba' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={56}
                    tick={{ fill: '#5f7d6d', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => v.toLocaleString('pt-BR')}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={44} name="Total" isAnimationActive={false}>
                    {barData.map((d) => (
                      <Cell key={d.name} fill={d.current ? '#059669' : '#6ee7b7'} />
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
