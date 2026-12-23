import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MdAdd, MdArrowForward, MdDeleteOutline, MdEdit, MdRefresh, MdVisibility, MdVisibilityOff,
} from 'react-icons/md';
import { BankCards, BankNotice, UpdateTimes } from '../Components/Banco';
import { Arc, Donut, MonthLines, Spark } from '../Components/Graficos';
import { useFinance } from '../contexts/useFinance';
import { SERIES_COLORS } from '../utils/chartColors';
import { formatCurrency, formatDate } from '../utils/formatters';
import { categorySlices, installmentFigures, monthFigures, monthKey } from '../utils/resumo';
import { useSaldoOculto } from '../utils/saldoOculto';
import './Dashboard.css';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
const daysInLastMonth = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
const monthTitle = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(now);
const monthLong = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
const monthShortFormat = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const monthShort = (date) => monthShortFormat.format(date).replace('.', '');

const PERIODS = [
  { value: 'month', label: 'Este mês' },
  { value: 'all', label: 'Tudo' },
];

function whenDue(due) {
  const days = Math.round((due - today) / DAY);
  if (days < 0) return `venceu há ${-days} ${days === -1 ? 'dia' : 'dias'}`;
  if (days === 0) return 'vence hoje';
  if (days === 1) return 'vence amanhã';
  return `vence em ${days} dias`;
}

// "R$ 120,00 abaixo de novembro até o dia 23"
function compareWithLastMonth(current, before) {
  const until = `${monthLong.format(lastMonth)} até o dia ${Math.min(now.getDate(), daysInLastMonth)}`;
  const difference = current - before;
  if (Math.abs(difference) < 0.01) return `Igual a ${until}`;
  return `${formatCurrency(Math.abs(difference))} ${difference > 0 ? 'acima' : 'abaixo'} de ${until}`;
}

// Cartão de número: valor, uma frase e a tendência
function Kpi({ tone, label, value, note, trend, trendNote, trendLabel, action }) {
  return (
    <section className={`panel vg-kpi vg-kpi--${tone}`}>
      <div className="vg-kpi-top">
        <h2>{label}</h2>
        {action}
      </div>
      <p className="vg-kpi-value">{value}</p>
      <p className="vg-kpi-note">{note}</p>
      <div className="vg-kpi-foot">
        <span>{trendNote}</span>
        <Spark values={trend} color={SERIES_COLORS[tone]} label={trendLabel} />
      </div>
    </section>
  );
}

// Saldo: o da conta no Bradesco, lido pela última atualização. Não é editável.
function BalanceKpi({ balance, month }) {
  const [hidden, toggleHidden] = useSaldoOculto();
  const flow = month.lines.income.map((v, i) => v - month.lines.expense[i]);

  let value = 'R$ —';
  if (balance && hidden) {
    value = (
      <>
        <span aria-hidden="true">R$ ••••••</span>
        <span className="sr-only">Saldo oculto</span>
      </>
    );
  } else if (balance) {
    value = formatCurrency(balance.amount);
  }

  let note = 'Sem movimento neste mês';
  if (!balance) note = 'Toque em Atualizar para trazer o saldo do Bradesco.';
  else if (month.count > 0) {
    note = `${month.left >= 0 ? 'Sobrou' : 'Faltou'} ${formatCurrency(Math.abs(month.left))} no mês`;
  }

  const eyeLabel = hidden ? 'Mostrar saldo' : 'Ocultar saldo';
  return (
    <Kpi
      tone="saldo"
      label="Saldo no Bradesco"
      value={value}
      note={note}
      trend={flow}
      trendNote="entradas menos gastos"
      trendLabel="Entradas menos gastos, dia a dia neste mês"
      action={
        balance && (
          <button
            type="button"
            className="vg-eye"
            onClick={toggleHidden}
            aria-pressed={hidden}
            aria-label={eyeLabel}
            title={eyeLabel}
          >
            {hidden ? <MdVisibilityOff /> : <MdVisibility />}
          </button>
        )
      }
    />
  );
}

function MonthPanel({ month }) {
  return (
    <section className="panel" aria-labelledby="vg-lines">
      <div className="vg-panel-head">
        <h2 id="vg-lines" className="panel-title">Entradas e gastos</h2>
        <ul className="vg-key">
          <li><i style={{ background: SERIES_COLORS.entradas }} />Entradas</li>
          <li><i style={{ background: SERIES_COLORS.gastos }} />Gastos</li>
        </ul>
      </div>
      <p className="panel-note">Total somado dia a dia, em reais</p>
      {month.count > 0 ? (
        <>
          <MonthLines
            days={now.getDate()}
            daysInMonth={daysInMonth}
            monthShort={monthShort(now)}
            series={[
              { name: 'Entradas', color: SERIES_COLORS.entradas, values: month.lines.income },
              { name: 'Gastos', color: SERIES_COLORS.gastos, values: month.lines.expense, area: true },
            ]}
          />
          <details className="vg-table">
            <summary>Ver em tabela</summary>
            <div>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Até o dia</th>
                    <th scope="col">Entradas</th>
                    <th scope="col">Gastos</th>
                  </tr>
                </thead>
                <tbody>
                  {month.lines.income.map((income, i) => (
                    <tr key={i}>
                      <th scope="row">{i + 1}</th>
                      <td>{formatCurrency(income)}</td>
                      <td>{formatCurrency(month.lines.expense[i])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <div className="empty">Nenhuma transação neste mês. Toque em Atualizar para trazer as do banco.</div>
      )}
    </section>
  );
}

function CategoryPanel({ transactions, getCategoryColor }) {
  const [period, setPeriod] = useState('month');
  const [active, setActive] = useState(null); // categoria apontada na lista ou na rosca

  const slices = useMemo(
    () =>
      categorySlices(transactions, period === 'month' ? monthKey(now) : null).map((s) => ({
        ...s,
        color: getCategoryColor(s.name),
      })),
    [transactions, period, getCategoryColor]
  );
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  const chosen = slices.find((s) => s.name === active);

  return (
    <section className="panel" aria-labelledby="vg-cats">
      <div className="vg-panel-head">
        <h2 id="vg-cats" className="panel-title">Gastos por categoria</h2>
        <div className="vg-seg" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={period === p.value}
              onClick={() => {
                setPeriod(p.value);
                setActive(null);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {slices.length > 0 ? (
        <div className="vg-cats">
          <ul className="vg-legend" onMouseLeave={() => setActive(null)}>
            {slices.map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  aria-pressed={active === s.name}
                  onMouseEnter={() => setActive(s.name)}
                  onFocus={() => setActive(s.name)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(s.name)}
                >
                  <i style={{ background: s.color }} />
                  <span className="vg-legend-name">{s.name}</span>
                  <span className="vg-legend-value">{formatCurrency(s.value)}</span>
                  <span className="vg-legend-share">{Math.round(s.share)}%</span>
                </button>
              </li>
            ))}
          </ul>
          <Donut slices={slices} active={active} onActive={setActive}>
            <span>{chosen ? chosen.name : 'Total'}</span>
            <strong>{formatCurrency(chosen ? chosen.value : total)}</strong>
            {chosen && <span>{Math.round(chosen.share)}% dos gastos</span>}
          </Donut>
        </div>
      ) : (
        <div className="empty">
          Nenhum gasto neste período. <Link to="/adicionar">Adicionar gasto</Link>
        </div>
      )}
    </section>
  );
}

function InstallmentsPanel({ next }) {
  return (
    <section className="panel" aria-labelledby="vg-inst">
      <div className="vg-panel-head">
        <h2 id="vg-inst" className="panel-title">Próximas parcelas</h2>
        <Link to="/parcelas" className="vg-more">Ver parcelas <MdArrowForward /></Link>
      </div>
      {next.length > 0 ? (
        <ul className="vg-inst">
          {next.map((row) => (
            <li key={`${row.plan.id}-${row.n}`} className={row.overdue ? 'is-late' : undefined}>
              <span className="vg-date"><b>{row.due.getDate()}</b>{monthShort(row.due)}</span>
              <span className="vg-inst-name">
                <b>{row.plan.description}</b>
                <span>Parcela {row.n} de {row.plan.installments}, {whenDue(row.due)}</span>
              </span>
              <strong>{formatCurrency(row.amount)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">Nenhuma parcela em aberto.</div>
      )}
    </section>
  );
}

function GoalsPanel({ goals }) {
  return (
    <section className="panel" aria-labelledby="vg-goals">
      <div className="vg-panel-head">
        <h2 id="vg-goals" className="panel-title">Metas</h2>
        <Link to="/metas" className="vg-more">Ver metas <MdArrowForward /></Link>
      </div>
      {goals.length > 0 ? (
        <ul className={`vg-goals ${goals.length === 1 ? 'vg-goals--one' : ''}`}>
          {goals.slice(0, 2).map((g) => {
            const percent = g.targetAmount > 0 ? (g.currentAmount / g.targetAmount) * 100 : 0;
            const missing = g.targetAmount - g.currentAmount;
            return (
              <li key={g.id}>
                <Arc percent={percent} label={`${g.name}: ${Math.floor(percent)}% guardado`} />
                <b>{g.name}</b>
                <span className="vg-goal-miss">
                  {missing > 0 ? <>Faltam <strong>{formatCurrency(missing)}</strong></> : 'Meta alcançada'}
                </span>
                <span>{formatCurrency(g.currentAmount)} de {formatCurrency(g.targetAmount)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty">Nenhuma meta ainda. <Link to="/metas">Criar meta</Link></div>
      )}
    </section>
  );
}

function RecentRow({ transaction: t, color, confirming, deleting, onAsk, onCancel, onDelete }) {
  const income = t.type === 'income';
  return (
    <li>
      <span className="vg-last-date">{formatDate(t.date).slice(0, 5)}</span>
      <span className="vg-last-name">
        <b>{t.description}</b>
        <span>
          {t.category ? <><i style={{ background: color }} />{t.category}</> : income ? 'Entrada' : 'Sem categoria'}
          {t.source === 'pluggy' && ', pelo Bradesco'}
          {t.status === 'PENDING' && ', pendente'}
        </span>
      </span>
      <strong className={income ? 'money-in' : undefined}>
        {income ? '+' : '−'}{formatCurrency(Math.abs(t.amount))}
      </strong>
      {confirming ? (
        <span className="ledger-confirm">
          <button type="button" className="ledger-confirm-yes" onClick={onDelete} disabled={deleting}>
            {deleting ? 'Apagando…' : 'Apagar'}
          </button>
          <button type="button" className="ledger-confirm-no" onClick={onCancel} disabled={deleting}>
            Cancelar
          </button>
        </span>
      ) : (
        <span className="vg-last-actions">
          <Link
            to={`/editar/${t.id}`}
            className="vg-icon"
            aria-label={`Editar lançamento: ${t.description}`}
            title="Editar lançamento"
          >
            <MdEdit />
          </Link>
          <button
            type="button"
            className="vg-icon"
            onClick={onAsk}
            aria-label={`Apagar lançamento: ${t.description}`}
            title="Apagar lançamento"
          >
            <MdDeleteOutline />
          </button>
        </span>
      )}
    </li>
  );
}

function RecentPanel({ transactions, getCategoryColor, removeTransaction }) {
  const [confirmingId, setConfirmingId] = useState(null); // lançamento pedindo confirmação
  const [deletingId, setDeletingId] = useState(null);     // lançamento sendo apagado agora
  const [deleteError, setDeleteError] = useState('');

  // Só os 5 mais novos; a lista completa está em /lancamentos
  const recent = useMemo(
    () => [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5),
    [transactions]
  );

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

  return (
    <section className="panel" aria-labelledby="vg-last">
      <div className="vg-panel-head">
        <h2 id="vg-last" className="panel-title">Últimos lançamentos</h2>
        {transactions.length > 0 && (
          <Link to="/lancamentos" className="vg-more">
            Ver todos os {transactions.length} <MdArrowForward />
          </Link>
        )}
      </div>
      {recent.length > 0 ? (
        <ul className="vg-last">
          {recent.map((t) => (
            <RecentRow
              key={t.id}
              transaction={t}
              color={getCategoryColor(t.category)}
              confirming={confirmingId === t.id}
              deleting={deletingId === t.id}
              onAsk={() => {
                setConfirmingId(t.id);
                setDeleteError('');
              }}
              onCancel={() => setConfirmingId(null)}
              onDelete={() => handleDelete(t.id)}
            />
          ))}
        </ul>
      ) : (
        <div className="empty">
          Nenhum lançamento ainda. <Link to="/adicionar">Adicionar gasto</Link>
        </div>
      )}
      {deleteError && <p className="bank-error" role="alert">{deleteError}</p>}
    </section>
  );
}

export default function Dashboard() {
  const {
    transactions,
    goals,
    installmentPlans,
    balance,
    bank,
    bankSync,
    syncBank,
    getCategoryColor,
    removeTransaction,
  } = useFinance();

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');

  const month = useMemo(() => monthFigures(transactions, now), [transactions]);
  const installments = useMemo(() => installmentFigures(installmentPlans, now), [installmentPlans]);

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

  return (
    <div className="vg">
      <header className="vg-head">
        <div>
          <h1 className="vg-month">{monthTitle}</h1>
          <UpdateTimes bank={bank} sync={bankSync} />
        </div>
        <div className="vg-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleSync}
            disabled={syncing}
            aria-busy={syncing}
            title="Buscar contas, saldos e transações do Bradesco"
          >
            <MdRefresh className={syncing ? 'spin' : undefined} />
            {syncing ? 'Atualizando…' : 'Atualizar'}
          </button>
          <Link to="/adicionar" className="btn btn-primary">
            <MdAdd /> Adicionar gasto
          </Link>
        </div>
      </header>

      <BankNotice bank={bank} sync={bankSync} error={syncError} now={now} />

      <div className="vg-kpis">
        <BalanceKpi balance={balance} month={month} />
        <Kpi
          tone="entradas"
          label="Entradas"
          value={formatCurrency(month.income)}
          note={compareWithLastMonth(month.income, month.before.income)}
          trend={month.income6}
          trendNote="últimos 6 meses"
          trendLabel="Entradas nos últimos 6 meses"
        />
        <Kpi
          tone="gastos"
          label="Gastos"
          value={formatCurrency(month.expense)}
          note={compareWithLastMonth(month.expense, month.before.expense)}
          trend={month.expense6}
          trendNote="últimos 6 meses"
          trendLabel="Gastos nos últimos 6 meses"
        />
        <Kpi
          tone="parcelas"
          label="Parcelas do mês"
          value={formatCurrency(installments.total)}
          note={
            installments.count > 0
              ? `${installments.paid} de ${installments.count} ${installments.paid === 1 ? 'paga' : 'pagas'}`
              : 'Nenhuma vence neste mês'
          }
          trend={installments.next6}
          trendNote="próximos 6 meses"
          trendLabel="Parcelas neste mês e nos próximos 5"
        />
      </div>

      <div className="vg-row vg-row--charts">
        <MonthPanel month={month} />
        <CategoryPanel transactions={transactions} getCategoryColor={getCategoryColor} />
      </div>

      <div className="vg-row">
        <InstallmentsPanel next={installments.next} />
        <GoalsPanel goals={goals} />
      </div>

      <div className="vg-row vg-row--last">
        <RecentPanel
          transactions={transactions}
          getCategoryColor={getCategoryColor}
          removeTransaction={removeTransaction}
        />
        <section className="panel" aria-labelledby="vg-bank">
          <div className="vg-panel-head">
            <h2 id="vg-bank" className="panel-title">Cartão Bradesco</h2>
          </div>
          <BankCards bank={bank} />
        </section>
      </div>
    </div>
  );
}
