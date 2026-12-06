import { useState, useMemo, useEffect } from 'react';
import { MdAdd, MdClose, MdOutlineEvent } from 'react-icons/md';
import { useFinance } from '../contexts/useFinance';
import { formatCurrency, parseDate } from '../utils/formatters';
import './Metas.css';

function GoalCard({ goal, onAddMoney }) {
  const [depositAmount, setDepositAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const progress = useMemo(() => {
    if (!goal.targetAmount || goal.targetAmount === 0) return 0;
    return Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
  }, [goal.currentAmount, goal.targetAmount]);

  const remaining = useMemo(() => {
    return Math.max(goal.targetAmount - goal.currentAmount, 0);
  }, [goal.targetAmount, goal.currentAmount]);

  const monthsRemaining = useMemo(() => {
    if (!goal.deadline) return null;
    const now = new Date();
    const deadline = parseDate(goal.deadline);
    const diffMs = deadline - now;
    const diffMonths = Math.max(Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 30)), 0);
    return diffMonths;
  }, [goal.deadline]);

  const durationLabel = useMemo(() => {
    if (!goal.deadline) return null;
    const now = new Date();
    const deadline = parseDate(goal.deadline);
    const diffMs = deadline - now;
    const diffYears = diffMs / (1000 * 60 * 60 * 24 * 365);
    if (diffYears >= 1) {
      const years = Math.round(diffYears * 10) / 10;
      return `${years >= 2 ? Math.round(years) : years.toFixed(1)} ${Math.round(years) === 1 ? 'ano' : 'anos'}`;
    }
    const months = Math.max(Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 30)), 0);
    return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  }, [goal.deadline]);

  const handleDeposit = async () => {
    const amount = parseFloat(depositAmount);
    if (!amount || amount <= 0 || saving) return;

    setSaving(true);
    setError('');
    try {
      await onAddMoney(goal.id, amount);
      setDepositAmount('');
    } catch (err) {
      console.error('Erro ao guardar na meta:', err);
      setError('Não foi possível guardar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleDeposit();
  };

  const done = progress >= 100;

  return (
    <article className={`goal panel ${done ? 'goal--done' : ''}`}>
      <div className="goal-head">
        <h3 className="goal-name">{goal.name}</h3>
        {durationLabel && (
          <span className="goal-deadline" title={`${monthsRemaining} ${monthsRemaining === 1 ? 'mês restante' : 'meses restantes'}`}>
            <MdOutlineEvent aria-hidden="true" />
            {durationLabel}
          </span>
        )}
      </div>

      <div className="goal-figure">
        <span className="goal-saved money-in">{formatCurrency(goal.currentAmount)}</span>
        <span className="goal-target">de {formatCurrency(goal.targetAmount)}</span>
      </div>

      <div
        className="goal-track"
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progresso de ${goal.name}`}
      >
        <span className="goal-fill" style={{ width: `${progress}%` }} />
      </div>

      <div className="goal-stats">
        <span>{progress.toFixed(1)}% guardado</span>
        <span>{done ? 'Meta alcançada' : `Faltam ${formatCurrency(remaining)}`}</span>
      </div>

      <div className="goal-deposit">
        <label className="sr-only" htmlFor={`deposit-${goal.id}`}>Valor a guardar em {goal.name}</label>
        <input
          id={`deposit-${goal.id}`}
          type="number"
          inputMode="decimal"
          className="input"
          placeholder="R$ 0,00"
          value={depositAmount}
          onChange={(e) => setDepositAmount(e.target.value)}
          onKeyDown={handleKeyDown}
          min="0"
          step="0.01"
        />
        <button
          className="btn btn-ghost"
          onClick={handleDeposit}
          disabled={!depositAmount || parseFloat(depositAmount) <= 0 || saving}
        >
          {saving ? 'Salvando…' : 'Guardar'}
        </button>
      </div>

      {error && <p className="goal-error" role="alert">{error}</p>}
    </article>
  );
}

function AddGoalModal({ isOpen, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Fecha com Esc
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amount = parseFloat(targetAmount);
    if (!name.trim() || !amount || amount <= 0 || saving) return;

    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        targetAmount: amount,
        deadline: deadline || null,
      });

      setName('');
      setTargetAmount('');
      setDeadline('');
      onClose();
    } catch (err) {
      console.error('Erro ao criar meta:', err);
      setError('Não foi possível criar a meta. Tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-head">
          <h2 id="modal-title" className="panel-title">Nova meta</h2>
          <button className="modal-close" onClick={onClose} aria-label="Fechar">
            <MdClose size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="field">
            <label className="field-label" htmlFor="goal-name">Nome da meta</label>
            <input
              id="goal-name"
              type="text"
              className="input"
              placeholder="Ex: Viagem para Europa"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="modal-row">
            <div className="field">
              <label className="field-label" htmlFor="goal-amount">Valor da meta</label>
              <input
                id="goal-amount"
                type="number"
                inputMode="decimal"
                className="input"
                placeholder="Ex: 15000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                min="0.01"
                step="0.01"
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="goal-deadline">Prazo (opcional)</label>
              <input
                id="goal-deadline"
                type="date"
                className="input"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>

          {error && <p className="goal-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Criando…' : 'Criar meta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Metas() {
  const { goals, addGoal, addToGoal } = useFinance();
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Retorna a promessa para o modal saber se deu certo (e mostrar erro se não)
  const handleAddGoal = (goalData) => addGoal(goalData);

  return (
    <div className="goals-page">
      <header className="page-head goals-head">
        <div>
          <h1 className="page-title">Metas</h1>
          <p className="page-lede">Separe dinheiro para o que você quer conquistar e acompanhe quanto falta.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
          <MdAdd /> Nova meta
        </button>
      </header>

      {goals.length === 0 ? (
        <button className="goals-empty" onClick={() => setIsModalOpen(true)}>
          <span className="goals-empty-title">Nenhuma meta ainda</span>
          <span className="goals-empty-text">
            Crie uma meta com valor e prazo, como uma viagem ou uma reserva de emergência.
          </span>
          <span className="goals-empty-action"><MdAdd /> Criar primeira meta</span>
        </button>
      ) : (
        <div className="goals-grid">
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onAddMoney={addToGoal} />
          ))}
        </div>
      )}

      <AddGoalModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleAddGoal}
      />
    </div>
  );
}
