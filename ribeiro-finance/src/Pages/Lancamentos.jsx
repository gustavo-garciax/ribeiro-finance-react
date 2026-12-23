import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  MdChevronLeft, MdChevronRight, MdClose, MdDeleteOutline, MdEdit, MdSearch,
} from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { formatCurrency, parseDate } from '../utils/formatters';
import './Lancamentos.css';

// Mês no formato "2026-12"
function monthKeyOf(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 1 + delta, 1));
}

const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
};

const dayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

// Busca sem diferenciar maiúsculas nem acentos ("uber" acha "UBER", "agua" acha "Água")
const plain = (text) => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const TYPE_OPTIONS = [
  { value: 'todos', label: 'Todos' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Entradas' },
];

export default function Lancamentos() {
  const { transactions, loading, getCategoryColor, removeTransaction } = useFinance();
  const location = useLocation();

  // Filtros ficam no endereço (?mes=2026-12&tipo=expense...): voltar de uma
  // edição ou recarregar a página mantém o que estava escolhido.
  const [params, setParams] = useSearchParams();
  const currentMonth = monthKeyOf(new Date());
  const month = params.get('mes') || currentMonth;
  const type = params.get('tipo') || 'todos';
  const category = params.get('cat') || '';
  const origin = params.get('origem') || '';
  const query = params.get('q') || '';

  const setFilter = (name, value) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  };

  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  // Primeiro mês com lançamento: não deixa voltar para meses vazios antes dele
  const firstMonth = useMemo(() => {
    if (transactions.length === 0) return currentMonth;
    const keys = transactions.map((t) => monthKeyOf(parseDate(t.date)));
    return keys.reduce((min, k) => (k < min ? k : min), currentMonth);
  }, [transactions, currentMonth]);

  // Lançamentos do mês escolhido
  const monthTx = useMemo(
    () => transactions.filter((t) => monthKeyOf(parseDate(t.date)) === month),
    [transactions, month]
  );

  // Resumo do mês (sempre o mês inteiro, sem os filtros)
  const summary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    monthTx.forEach((t) => {
      if (t.type === 'income') income += Math.abs(t.amount);
      else expenses += Math.abs(t.amount);
    });
    return { income, expenses, left: income - expenses };
  }, [monthTx]);

  // Gastos do mês por categoria (análise)
  const byCategory = useMemo(() => {
    const totals = {};
    monthTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const name = t.category || 'Outros';
        totals[name] = totals[name] || { name, value: 0, count: 0 };
        totals[name].value += Math.abs(t.amount);
        totals[name].count += 1;
      });
    const list = Object.values(totals).sort((a, b) => b.value - a.value);
    const sum = list.reduce((acc, c) => acc + c.value, 0);
    return list.map((c) => ({ ...c, share: sum > 0 ? (c.value / sum) * 100 : 0 }));
  }, [monthTx]);

  // Categorias que aparecem no mês, para o filtro
  const categoryOptions = useMemo(
    () => [...new Set(monthTx.map((t) => t.category || 'Outros'))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [monthTx]
  );

  // Lista filtrada, do mais novo para o mais antigo, agrupada por dia
  const filtered = useMemo(() => {
    const q = plain(query.trim());
    return monthTx
      .filter((t) => type === 'todos' || t.type === type)
      .filter((t) => !category || (t.category || 'Outros') === category)
      .filter((t) => !origin || (origin === 'pluggy' ? t.source === 'pluggy' : t.source !== 'pluggy'))
      .filter((t) => !q || plain(t.description).includes(q) || plain(t.category).includes(q))
      .sort((a, b) => (a.date === b.date
        ? new Date(b.created_at) - new Date(a.created_at)
        : parseDate(b.date) - parseDate(a.date)));
  }, [monthTx, type, category, origin, query]);

  const days = useMemo(() => {
    const groups = [];
    filtered.forEach((t) => {
      let group = groups[groups.length - 1];
      if (!group || group.date !== t.date) {
        group = { date: t.date, items: [], net: 0 };
        groups.push(group);
      }
      group.items.push(t);
      group.net += t.type === 'income' ? Math.abs(t.amount) : -Math.abs(t.amount);
    });
    return groups;
  }, [filtered]);

  const filteredTotal = useMemo(
    () => filtered.reduce((acc, t) => acc + (t.type === 'income' ? 1 : -1) * Math.abs(t.amount), 0),
    [filtered]
  );

  const hasFilters = type !== 'todos' || category || origin || query;

  const clearFilters = () => {
    setParams(month === currentMonth ? {} : { mes: month }, { replace: true });
  };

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

  if (loading) {
    return (
      <div className="lan-page">
        <p className="page-lede">Carregando…</p>
      </div>
    );
  }

  return (
    <div className="lan-page">
      <header className="page-head lan-head">
        <div>
          <h1 className="page-title">Lançamentos</h1>
          <p className="page-lede">Todas as entradas e gastos do mês, com filtros e o total por categoria.</p>
        </div>

        {/* Navegação entre meses */}
        <div className="lan-month" role="group" aria-label="Mês">
          <button
            type="button"
            className="lan-month-btn"
            onClick={() => setFilter('mes', shiftMonth(month, -1))}
            disabled={month <= firstMonth}
            aria-label="Mês anterior"
          >
            <MdChevronLeft />
          </button>
          <span className="lan-month-label" aria-live="polite">{monthLabel(month)}</span>
          <button
            type="button"
            className="lan-month-btn"
            onClick={() => {
              const next = shiftMonth(month, 1);
              setFilter('mes', next === currentMonth ? '' : next);
            }}
            disabled={month >= currentMonth}
            aria-label="Próximo mês"
          >
            <MdChevronRight />
          </button>
        </div>
      </header>

      {/* Resumo do mês */}
      <section className="panel lan-summary" aria-label={`Resumo de ${monthLabel(month)}`}>
        <dl className="lan-summary-grid">
          <div>
            <dt>Entrou</dt>
            <dd className="money-in">{formatCurrency(summary.income)}</dd>
          </div>
          <div>
            <dt>Saiu</dt>
            <dd className="money-out">{formatCurrency(summary.expenses)}</dd>
          </div>
          <div className="lan-summary-left">
            <dt>{summary.left >= 0 ? 'Sobrou' : 'Faltou'}</dt>
            <dd className={summary.left >= 0 ? 'money-in' : 'money-out'}>{formatCurrency(Math.abs(summary.left))}</dd>
          </div>
          <div>
            <dt>Lançamentos</dt>
            <dd>{monthTx.length}</dd>
          </div>
        </dl>
      </section>

      <div className="lan-grid">
        {/* Lista completa */}
        <section className="panel lan-list" aria-labelledby="lan-list-title">
          <h2 id="lan-list-title" className="sr-only">Lista de lançamentos</h2>

          <div className="lan-filters">
            <div className="lan-search">
              <MdSearch aria-hidden="true" />
              <input
                type="search"
                className="input"
                placeholder="Buscar descrição ou categoria"
                aria-label="Buscar lançamento"
                value={query}
                onChange={(e) => setFilter('q', e.target.value)}
              />
            </div>

            <div className="lan-segment" role="radiogroup" aria-label="Tipo">
              {TYPE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={type === o.value}
                  className={`lan-segment-btn ${type === o.value ? 'is-on' : ''}`}
                  onClick={() => setFilter('tipo', o.value === 'todos' ? '' : o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <select
              className="input lan-select"
              aria-label="Categoria"
              value={category}
              onChange={(e) => setFilter('cat', e.target.value)}
            >
              <option value="">Todas as categorias</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              className="input lan-select"
              aria-label="Origem"
              value={origin}
              onChange={(e) => setFilter('origem', e.target.value)}
            >
              <option value="">Banco e manuais</option>
              <option value="pluggy">Só do Bradesco</option>
              <option value="manual">Só manuais</option>
            </select>
          </div>

          <div className="lan-result">
            <span>
              {filtered.length} {filtered.length === 1 ? 'lançamento' : 'lançamentos'}
              {hasFilters && filtered.length > 0 && (
                <> · total <strong className={filteredTotal < 0 ? 'money-out' : 'money-in'}>
                  {filteredTotal < 0 ? '−' : '+'}{formatCurrency(Math.abs(filteredTotal))}
                </strong></>
              )}
            </span>
            {hasFilters && (
              <button type="button" className="lan-clear" onClick={clearFilters}>
                <MdClose /> Limpar filtros
              </button>
            )}
          </div>

          {deleteError && <p className="lan-error" role="alert">{deleteError}</p>}

          {days.length > 0 ? (
            <ol className="lan-days">
              {days.map((day) => (
                <li key={day.date} className="lan-day">
                  <div className="lan-day-head">
                    <span className="lan-day-date">{dayLabel.format(parseDate(day.date))}</span>
                    <span className={`lan-day-net ${day.net < 0 ? 'money-out' : 'money-in'}`}>
                      {day.net < 0 ? '−' : '+'}{formatCurrency(Math.abs(day.net))}
                    </span>
                  </div>

                  <ul className="lan-rows">
                    {day.items.map((t) => (
                      <li key={t.id} className="lan-row">
                        <span className="split-dot lan-dot" style={{ background: getCategoryColor(t.category) }} />
                        <span className="lan-desc">
                          <span className="lan-text" title={t.description}>{t.description}</span>
                          <span className="lan-meta">
                            {t.category || 'Outros'}
                            {t.source === 'pluggy' && <span className="lan-tag">Bradesco</span>}
                            {t.status === 'PENDING' && <span className="lan-tag lan-tag--pending">pendente</span>}
                          </span>
                        </span>
                        <span className={`lan-amount ${t.type === 'income' ? 'money-in' : 'money-out'}`}>
                          {t.type === 'income' ? '+' : '−'}{formatCurrency(Math.abs(t.amount))}
                        </span>

                        {confirmingId === t.id ? (
                          <span className="lan-confirm">
                            <button
                              type="button"
                              className="lan-confirm-yes"
                              onClick={() => handleDelete(t.id)}
                              disabled={deletingId === t.id}
                            >
                              {deletingId === t.id ? 'Apagando…' : 'Apagar'}
                            </button>
                            <button
                              type="button"
                              className="lan-confirm-no"
                              onClick={() => setConfirmingId(null)}
                              disabled={deletingId === t.id}
                            >
                              Cancelar
                            </button>
                          </span>
                        ) : (
                          <span className="lan-actions">
                            <Link
                              to={`/editar/${t.id}`}
                              state={{ from: `${location.pathname}${location.search}` }}
                              className="lan-action lan-action--edit"
                              aria-label={`Editar lançamento: ${t.description}`}
                              title="Editar lançamento"
                            >
                              <MdEdit />
                            </Link>
                            <button
                              type="button"
                              className="lan-action lan-action--delete"
                              onClick={() => {
                                setConfirmingId(t.id);
                                setDeleteError('');
                              }}
                              aria-label={`Apagar lançamento: ${t.description}`}
                              title={t.source === 'pluggy'
                                ? 'Apagar lançamento (se ainda estiver no extrato, volta na próxima atualização)'
                                : 'Apagar lançamento'}
                            >
                              <MdDeleteOutline />
                            </button>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty">
              {monthTx.length === 0
                ? 'Nenhum lançamento neste mês.'
                : 'Nenhum lançamento com esses filtros.'}
            </div>
          )}
        </section>

        {/* Análise: gastos do mês por categoria. Clicar filtra a lista. */}
        <aside className="panel lan-cats" aria-labelledby="lan-cats-title">
          <h2 id="lan-cats-title" className="panel-title">Gastos por categoria</h2>
          <p className="panel-note">Clique numa categoria para ver só os lançamentos dela.</p>

          {byCategory.length > 0 ? (
            <ul className="lan-cat-list">
              {byCategory.map((c) => {
                const active = category === c.name;
                return (
                  <li key={c.name}>
                    <button
                      type="button"
                      className={`lan-cat ${active ? 'is-on' : ''}`}
                      style={{ '--cat': getCategoryColor(c.name) }}
                      onClick={() => setFilter('cat', active ? '' : c.name)}
                      aria-pressed={active}
                    >
                      <span className="lan-cat-top">
                        <span className="lan-cat-name">
                          <span className="split-dot lan-dot" style={{ background: getCategoryColor(c.name) }} />
                          {c.name}
                        </span>
                        <span className="lan-cat-value">{formatCurrency(c.value)}</span>
                      </span>
                      <span className="lan-track">
                        <span className="lan-fill" style={{ width: `${c.share}%` }} />
                      </span>
                      <span className="lan-cat-sub">
                        {c.share.toFixed(0)}% dos gastos · {c.count} {c.count === 1 ? 'lançamento' : 'lançamentos'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty">Nenhum gasto neste mês.</div>
          )}
        </aside>
      </div>
    </div>
  );
}
