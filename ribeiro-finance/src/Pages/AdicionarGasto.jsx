import { useState } from 'react';
import { MdAdd, MdCheckCircle } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { getCategoryColor } from '../utils/formatters';
import './AdicionarGasto.css';

const CATEGORIES = [
  'Alimentação',
  'Moradia',
  'Transporte',
  'Saúde',
  'Lazer',
  'Educação',
  'Outros',
];

function getTodayDate() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const INITIAL_FORM = {
  description: '',
  amount: '',
  category: 'Alimentação',
  date: getTodayDate(),
};

export default function AdicionarGasto() {
  const { addTransaction } = useFinance();
  const [form, setForm] = useState(INITIAL_FORM);
  const [showSuccess, setShowSuccess] = useState(false);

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

    try {
      await addTransaction({
        description: form.description.trim(),
        amount,
        category: form.category,
        date: form.date,
        type: 'expense',
      });

      setForm({ ...INITIAL_FORM, date: getTodayDate() });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar gasto:', err);
      alert('Não foi possível salvar o gasto. Tente novamente.');
    }
  }

  const isValid =
    form.description.trim() !== '' &&
    form.amount !== '' &&
    parseFloat(form.amount) > 0;

  return (
    <div className="add-page">
      <header className="page-head">
        <h1 className="page-title">Adicionar gasto</h1>
        <p className="page-lede">Registre uma despesa. Ela entra no total do mês e nas análises.</p>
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
            {CATEGORIES.map((cat) => (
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
          <button type="submit" className="btn btn-primary" disabled={!isValid}>
            <MdAdd /> Adicionar gasto
          </button>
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
