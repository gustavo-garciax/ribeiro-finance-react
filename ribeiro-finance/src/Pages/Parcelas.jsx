import { useEffect, useMemo, useRef, useState } from 'react';
import { MdCheck, MdDeleteOutline } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { formatCurrency } from '../utils/formatters';
import './Parcelas.css';

const fullDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Divide o total em n parcelas iguais; os centavos que sobram vão para a última
function splitAmount(total, n) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const last = cents - base * (n - 1);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? last : base) / 100);
}

// Mesmo dia nos meses seguintes. Dia 31 vira o último dia em meses mais curtos.
function addMonths(iso, k) {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(y, m - 1 + k, 1);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d, daysInMonth));
}

// Monta as linhas da tabela de um parcelamento
function buildRows(plan) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const amounts = splitAmount(plan.totalAmount, plan.installments);
  return amounts.map((amount, i) => {
    const due = addMonths(plan.firstDue, i);
    const paid = i < plan.paidCount;
    const current = i === plan.paidCount;
    const overdue = !paid && due < today;
    let status = 'Pendente';
    if (paid) status = 'Paga';
    else if (overdue) status = 'Atrasada';
    else if (current) status = 'Atual';
    return { n: i + 1, due, amount, paid, current, overdue, status };
  });
}

function PlanTable({ plan, onSetPaid, onRemove }) {
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);
  const currentRef = useRef(null);

  const rows = useMemo(() => buildRows(plan), [plan]);
  const paidTotal = rows.filter((r) => r.paid).reduce((sum, r) => sum + r.amount, 0);
  const remaining = plan.totalAmount - paidTotal;
  const done = plan.paidCount >= plan.installments;
  const titleId = `plan-${plan.id}`;

  // Em tabelas longas, já abre rolada até a parcela atual
  useEffect(() => {
    const box = scrollRef.current;
    const row = currentRef.current;
    if (box && row && box.scrollHeight > box.clientHeight) {
      box.scrollTop = Math.max(row.offsetTop - box.clientHeight / 2, 0);
    }
  }, []);

  // Marcar uma parcela marca as anteriores; desmarcar desmarca as seguintes
  const toggle = async (row) => {
    setSaving(true);
    setError('');
    try {
      await onSetPaid(plan.id, row.paid ? row.n - 1 : row.n);
    } catch (err) {
      console.error('Erro ao marcar parcela:', err);
      setError('Não foi possível salvar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    setError('');
    try {
      await onRemove(plan.id);
    } catch (err) {
      console.error('Erro ao apagar parcelamento:', err);
      setError('Não foi possível apagar. Tente de novo.');
      setSaving(false);
    }
  };

  return (
    <section className="panel inst-plan" aria-labelledby={titleId}>
      <div className="inst-plan-head">
        <div className="inst-plan-info">
          <h2 id={titleId} className="panel-title">{plan.description}</h2>
          <p className="inst-plan-meta">
            {done ? (
              <span className="inst-badge inst-badge--done"><MdCheck aria-hidden="true" /> Quitado</span>
            ) : (
              <span className="inst-badge">Parcela {plan.paidCount + 1} de {plan.installments}</span>
            )}
            <span>
              {plan.installments}x de <strong>{formatCurrency(rows[0].amount)}</strong>
            </span>
          </p>
        </div>

        {confirming ? (
          <div className="inst-confirm">
            <button type="button" className="inst-confirm-yes" onClick={handleRemove} disabled={saving}>
              {saving ? 'Apagando…' : 'Apagar tabela'}
            </button>
            <button type="button" className="inst-confirm-no" onClick={() => setConfirming(false)} disabled={saving}>
              Cancelar
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="inst-delete"
            onClick={() => setConfirming(true)}
            aria-label={`Apagar tabela: ${plan.description}`}
            title="Apagar tabela"
          >
            <MdDeleteOutline />
          </button>
        )}
      </div>

      <div className="inst-sheet" ref={scrollRef}>
        <table className="inst-table">
          <thead>
            <tr>
              <th scope="col" className="inst-col-check"><span className="sr-only">Paga</span></th>
              <th scope="col" className="inst-col-n">Parcela</th>
              <th scope="col">Vencimento</th>
              <th scope="col" className="inst-col-money">Valor</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.n}
                ref={r.current ? currentRef : null}
                className={[
                  r.paid && 'is-paid',
                  r.current && 'is-current',
                  r.overdue && 'is-overdue',
                ].filter(Boolean).join(' ')}
              >
                <td className="inst-col-check">
                  <input
                    type="checkbox"
                    checked={r.paid}
                    onChange={() => toggle(r)}
                    disabled={saving}
                    aria-label={`Parcela ${r.n} de ${plan.installments} paga`}
                  />
                </td>
                <td className="inst-col-n">{r.n}/{plan.installments}</td>
                <td>{fullDate.format(r.due)}</td>
                <td className="inst-col-money">{formatCurrency(r.amount)}</td>
                <td className="inst-status">{r.status}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <th scope="row" colSpan={2}>Total</th>
              <td className="inst-col-money">{formatCurrency(plan.totalAmount)}</td>
              <td className="inst-remaining">
                {done ? 'Tudo pago' : `Falta ${formatCurrency(remaining)}`}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {error && <p className="inst-error" role="alert">{error}</p>}
    </section>
  );
}

const emptyForm = () => ({
  description: '',
  amountMode: 'each', // 'each' = valor de cada parcela, 'total' = valor total
  amount: '',
  installments: '',
  paidCount: '0',
  firstDue: todayISO(),
});

function NewPlanForm({ onCreate }) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const amount = parseFloat(form.amount);
  const n = parseInt(form.installments, 10);
  const paid = form.paidCount === '' ? 0 : parseInt(form.paidCount, 10);
  const validN = Number.isInteger(n) && n >= 1 && n <= 360;
  const total = validN && amount > 0
    ? (form.amountMode === 'each' ? Math.round(amount * 100 * n) / 100 : amount)
    : 0;

  const isValid =
    form.description.trim() !== '' &&
    amount > 0 &&
    validN &&
    Number.isInteger(paid) && paid >= 0 && paid <= n &&
    form.firstDue !== '';

  const preview = total > 0 ? splitAmount(total, n) : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValid || saving) return;
    setSaving(true);
    setError('');
    try {
      await onCreate({
        description: form.description.trim(),
        totalAmount: total,
        installments: n,
        firstDue: form.firstDue,
        paidCount: paid,
      });
      setForm(emptyForm());
    } catch (err) {
      console.error('Erro ao criar parcelamento:', err);
      setError('Não foi possível criar a tabela. Confira sua conexão e tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="panel inst-form" onSubmit={handleSubmit}>
      <h2 className="panel-title">Nova compra parcelada</h2>

      <div className="field">
        <label className="field-label" htmlFor="inst-desc">Descrição</label>
        <input
          id="inst-desc"
          type="text"
          className="input"
          placeholder="Ex: Geladeira"
          maxLength={100}
          value={form.description}
          onChange={set('description')}
          autoComplete="off"
        />
      </div>

      <fieldset className="field inst-mode">
        <legend className="field-label">Você sabe o valor</legend>
        <div className="inst-mode-options">
          <label className={`inst-mode-option ${form.amountMode === 'each' ? 'is-on' : ''}`}>
            <input type="radio" name="amountMode" value="each" checked={form.amountMode === 'each'} onChange={set('amountMode')} />
            da parcela
          </label>
          <label className={`inst-mode-option ${form.amountMode === 'total' ? 'is-on' : ''}`}>
            <input type="radio" name="amountMode" value="total" checked={form.amountMode === 'total'} onChange={set('amountMode')} />
            total
          </label>
        </div>
      </fieldset>

      <div className="field">
        <label className="field-label" htmlFor="inst-amount">
          {form.amountMode === 'each' ? 'Valor de cada parcela' : 'Valor total da compra'}
        </label>
        <input
          id="inst-amount"
          type="number"
          inputMode="decimal"
          className="input"
          placeholder="R$ 0,00"
          min="0.01"
          step="0.01"
          value={form.amount}
          onChange={set('amount')}
        />
      </div>

      <div className="inst-form-row">
        <div className="field">
          <label className="field-label" htmlFor="inst-n">Parcelas</label>
          <input
            id="inst-n"
            type="number"
            inputMode="numeric"
            className="input"
            placeholder="Ex: 10"
            min="1"
            max="360"
            step="1"
            value={form.installments}
            onChange={set('installments')}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="inst-paid">Já pagas</label>
          <input
            id="inst-paid"
            type="number"
            inputMode="numeric"
            className="input"
            min="0"
            max={validN ? n : undefined}
            step="1"
            value={form.paidCount}
            onChange={set('paidCount')}
          />
        </div>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="inst-due">Vencimento da 1ª parcela</label>
        <input
          id="inst-due"
          type="date"
          className="input"
          value={form.firstDue}
          onChange={set('firstDue')}
        />
      </div>

      <p className="inst-preview" aria-live="polite">
        {preview
          ? `${n}x de ${formatCurrency(preview[0])}, total de ${formatCurrency(total)}`
          : 'Preencha o valor e as parcelas para ver a conta.'}
      </p>

      {error && <p className="inst-error" role="alert">{error}</p>}

      <button type="submit" className="btn btn-primary" disabled={!isValid || saving}>
        {saving ? 'Criando…' : 'Criar tabela'}
      </button>
    </form>
  );
}

export default function Parcelas() {
  const { installmentPlans, addInstallmentPlan, setInstallmentsPaid, removeInstallmentPlan } = useFinance();

  return (
    <div className="inst-page">
      <header className="page-head">
        <h1 className="page-title">Parcelas</h1>
        <p className="page-lede">
          Cadastre uma compra parcelada e acompanhe cada parcela numa tabela. Marque as que já pagou.
        </p>
      </header>

      <div className="inst-layout">
        <NewPlanForm onCreate={addInstallmentPlan} />

        <div className="inst-list">
          {installmentPlans.length === 0 ? (
            <div className="empty">
              Nenhuma compra parcelada ainda. Preencha o formulário para criar a primeira tabela.
            </div>
          ) : (
            installmentPlans.map((plan) => (
              <PlanTable
                key={plan.id}
                plan={plan}
                onSetPaid={setInstallmentsPaid}
                onRemove={removeInstallmentPlan}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
