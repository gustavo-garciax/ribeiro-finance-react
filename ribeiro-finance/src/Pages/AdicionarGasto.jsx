import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { MdAdd, MdCheck, MdCheckCircle } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import './AdicionarGasto.css';

function getTodayDate() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Formulário vazio, já com a categoria padrão escolhida
function emptyForm(defaultCategory) {
  return {
    description: '',
    amount: '',
    category: defaultCategory,
    date: getTodayDate(),
  };
}

// Monta o estado do formulário a partir de um lançamento já salvo
function formFromTransaction(t) {
  return {
    description: t.description ?? '',
    amount: String(Math.abs(t.amount)),
    category: t.category || 'Outros',
    date: String(t.date).slice(0, 10), // "AAAA-MM-DD" para o <input type="date">
  };
}

/**
 * Rota /adicionar → formulário vazio.
 * Rota /editar/:id → mesmo formulário, preenchido com o lançamento.
 */
export default function AdicionarGasto() {
  const { id } = useParams();
  const { transactions, loading } = useFinance();

  // Espera carregar as categorias (e o lançamento, se for edição)
  if (loading) {
    return (
      <div className="add-page">
        <p className="page-lede">Carregando…</p>
      </div>
    );
  }

  if (!id) return <GastoForm />;

  const transaction = transactions.find((t) => String(t.id) === id);

  if (!transaction) {
    return (
      <div className="add-page">
        <header className="page-head">
          <h1 className="page-title">Lançamento não encontrado</h1>
          <p className="page-lede">Ele pode ter sido apagado.</p>
        </header>
        <Link to="/" className="btn btn-ghost">Voltar para a visão geral</Link>
      </div>
    );
  }

  // key: se trocar de lançamento, o formulário recomeça com os dados certos
  return <GastoForm key={transaction.id} transaction={transaction} />;
}

function GastoForm({ transaction }) {
  const isEditing = Boolean(transaction);
  const { addTransaction, updateTransaction, categories, getCategoryColor } = useFinance();
  const navigate = useNavigate();
  // Volta para onde a pessoa estava (ex.: a lista de lançamentos com os filtros)
  const location = useLocation();
  const backTo = location.state?.from || '/';

  // Categorias da conta (vêm do banco). Se não houver nenhuma, sobra "Outros".
  const categoryNames = categories.length > 0 ? categories.map((c) => c.name) : ['Outros'];
  const defaultCategory = categoryNames.includes('Alimentação') ? 'Alimentação' : categoryNames[0];

  const [form, setForm] = useState(() =>
    isEditing ? formFromTransaction(transaction) : emptyForm(defaultCategory)
  );
  const [showSuccess, setShowSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  // Se o lançamento usa uma categoria que foi apagada, ela continua como opção
  const categoryOptions = categoryNames.includes(form.category)
    ? categoryNames
    : [...categoryNames, form.category];

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const amount = parseFloat(form.amount);
    if (!form.description.trim() || isNaN(amount) || amount <= 0) {
      return;
    }

    const data = {
      description: form.description.trim(),
      amount,
      category: form.category,
      date: form.date,
    };

    setSaving(true);
    try {
      if (isEditing) {
        await updateTransaction(transaction.id, data);
        navigate(backTo);
        return;
      }

      await addTransaction({ ...data, type: 'expense' });
      setForm(emptyForm(defaultCategory));
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar gasto:', err);
      alert('Não foi possível salvar o gasto. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  const isValid =
    form.description.trim() !== '' &&
    form.amount !== '' &&
    parseFloat(form.amount) > 0;

  return (
    <div className="add-page">
      <header className="page-head">
        <h1 className="page-title">{isEditing ? 'Editar gasto' : 'Adicionar gasto'}</h1>
        <p className="page-lede">
          {isEditing
            ? 'Corrija o valor, a descrição, a categoria ou a data e salve.'
            : 'Registre uma despesa. Ela entra no total do mês e nas análises.'}
        </p>
      </header>

      <form className="panel add-form" onSubmit={handleSubmit}>
        <div className="field add-amount">
          <label className="field-label" htmlFor="amount">Valor</label>
          <div className="add-amount-box">
            <span className="add-amount-prefix" aria-hidden="true">R$</span>
            <input
              id="amount"
              name="amount"
              type="number"
              inputMode="decimal"
              className="add-amount-input"
              placeholder="0,00"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="description">Descrição</label>
          <input
            id="description"
            name="description"
            type="text"
            className="input"
            placeholder="Ex: Almoço no restaurante"
            value={form.description}
            onChange={handleChange}
            autoComplete="off"
          />
        </div>

        <fieldset className="field add-cats">
          <legend className="field-label">Categoria</legend>
          <div className="add-chips">
            {categoryOptions.map((cat) => (
              <label
                key={cat}
                className={`add-chip ${form.category === cat ? 'add-chip--on' : ''}`}
                style={{ '--cat': getCategoryColor(cat) }}
              >
                <input
                  type="radio"
                  name="category"
                  value={cat}
                  checked={form.category === cat}
                  onChange={handleChange}
                />
                <span className="add-chip-dot" />
                {cat}
              </label>
            ))}
          </div>
          {isEditing && transaction.source === 'pluggy' && transaction.type === 'expense' && (
            <p className="add-hint">
              {transaction.match_key
                ? <>As próximas transações de <strong>“{transaction.match_key}”</strong> vão entrar com a categoria que você escolher. Escolher “Outros” desfaz isso.</>
                : 'Esta compra veio do banco sem o nome da loja, então a categoria vale só para ela.'}
            </p>
          )}
        </fieldset>

        <div className="field add-date">
          <label className="field-label" htmlFor="date">Data</label>
          <input
            id="date"
            name="date"
            type="date"
            className="input"
            value={form.date}
            onChange={handleChange}
          />
        </div>

        <div className="add-actions">
          {isEditing ? (
            <>
              <button type="submit" className="btn btn-primary" disabled={!isValid || saving}>
                <MdCheck /> {saving ? 'Salvando…' : 'Salvar alterações'}
              </button>
              <Link to={backTo} className="btn btn-ghost">Cancelar</Link>
            </>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={!isValid || saving}>
              <MdAdd /> {saving ? 'Salvando…' : 'Adicionar gasto'}
            </button>
          )}
          {showSuccess && (
            <div className="notice" role="status">
              <MdCheckCircle size={18} />
              Gasto adicionado.
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
