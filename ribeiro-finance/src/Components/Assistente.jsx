import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MdArrowForward, MdClose } from 'react-icons/md'
import { useFinance } from '../contexts/useFinance'
import { QUESTIONS, answer, buildTips, habitOfTheDay } from '../utils/assistente'
import { useSaldoOculto } from '../utils/saldoOculto'
import PersonagemAssistente from './PersonagemAssistente'
import './Assistente.css'

const VISIBLE_TIPS = 3
const LEVEL_LABEL = { urgente: 'Urgente', atencao: 'Atenção', dica: 'Dica', boa: 'Boa notícia' }
const dayMonthTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

// A data de hoje, que vira sozinha se o app ficar aberto de um dia para o outro
function useToday() {
  const [today, setToday] = useState(() => new Date())

  useEffect(() => {
    const check = () => {
      const now = new Date()
      setToday((prev) => (prev.toDateString() === now.toDateString() ? prev : now))
    }
    const timer = setInterval(check, 60 * 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return today
}

function useAssistente() {
  const { transactions, goals, balance, installmentPlans, bankSync, loading, error } = useFinance()
  const [hideBalance] = useSaldoOculto()
  const today = useToday()
  const data = useMemo(
    () => ({ transactions, goals, balance, installmentPlans, bankSync }),
    [transactions, goals, balance, installmentPlans, bankSync],
  )
  const tips = useMemo(
    () => (loading ? [] : buildTips(data, today, { hideBalance })),
    [loading, data, today, hideBalance],
  )
  return { data, tips, today, hideBalance, loading, error }
}

function Conteudo({ assistente, onNavigate }) {
  const { data, tips, today, hideBalance, loading, error } = assistente
  const { pathname } = useLocation()
  const [showAll, setShowAll] = useState(false)
  const [question, setQuestion] = useState(null)

  if (loading) return <p className="assist-note">Lendo seus dados…</p>

  const visible = showAll ? tips : tips.slice(0, VISIBLE_TIPS)
  const hiddenCount = tips.length - VISIBLE_TIPS
  const reply = question ? answer(question, data, today, { hideBalance }) : null

  return (
    <>
      {error && (
        <p className="assist-note assist-note--error" role="alert">
          Uma parte dos seus dados não carregou, então faltam informações aqui. Recarregue a página.
        </p>
      )}

      {visible.length > 0 ? (
        <ul className="assist-tips">
          {visible.map((tip) => (
            <li key={tip.id} className={`assist-tip assist-tip--${tip.level}`}>
              <span className="assist-level">{LEVEL_LABEL[tip.level]}</span>
              <p className="assist-tip-title">{tip.title}</p>
              <p className="assist-tip-text">{tip.text}</p>
              {tip.to !== pathname && (
                <Link to={tip.to} className="assist-link" onClick={onNavigate}>
                  {tip.action} <MdArrowForward aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !error && <p className="assist-note">Nada pede sua atenção agora.</p>
      )}

      {hiddenCount > 0 && (
        <button type="button" className="assist-more" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? 'Mostrar menos' : `Mais ${hiddenCount} ${hiddenCount === 1 ? 'dica' : 'dicas'}`}
        </button>
      )}

      <div className="assist-ask">
        <p className="assist-ask-title">Pergunte sobre o seu dinheiro</p>
        <div className="assist-questions">
          {QUESTIONS.map((q) => (
            <button
              key={q.id}
              type="button"
              className={`assist-question ${question === q.id ? 'is-on' : ''}`}
              aria-pressed={question === q.id}
              onClick={() => setQuestion((prev) => (prev === q.id ? null : q.id))}
            >
              {q.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {reply && (
            <div className="assist-answer">
              <p className="assist-answer-title">{reply.title}</p>
              {reply.lines.length > 0 && (
                <ul>
                  {reply.lines.map((line) => <li key={line}>{line}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="assist-habit"><strong>Dica do dia</strong> {habitOfTheDay(today)}</p>
    </>
  )
}

function lastData(bankSync) {
  if (!bankSync?.bankCollectedAt) return null
  return `Banco lido em ${dayMonthTime.format(new Date(bankSync.bankCollectedAt))}`
}

/** Ícone com a foto do assistente, em todas as páginas. O clique abre o assistente na lateral. */
export default function Assistente() {
  const assistente = useAssistente()
  const [open, setOpen] = useState(false)
  const dialogRef = useRef(null)
  const alerts = assistente.tips.filter((t) => t.level === 'urgente' || t.level === 'atencao').length
  const alertLabel = alerts > 0 ? `, ${alerts} ${alerts === 1 ? 'aviso' : 'avisos'}` : ''
  const source = lastData(assistente.data.bankSync)

  // showModal já prende o foco na lateral, fecha com Esc e devolve o foco para o ícone
  const openDrawer = () => {
    setOpen(true)
    dialogRef.current?.showModal()
  }
  const closeDrawer = () => dialogRef.current?.close()

  return (
    <>
      <button
        type="button"
        className="assist-button"
        onClick={openDrawer}
        aria-haspopup="dialog"
        aria-label={`Abrir assistente${alertLabel}`}
        title="Assistente"
      >
        <span className="assist-photo"><PersonagemAssistente /></span>
        {alerts > 0 && <span className="assist-badge" aria-hidden="true">{alerts}</span>}
      </button>

      <dialog
        ref={dialogRef}
        className="assist-drawer"
        aria-labelledby="assist-title"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeDrawer() // clique fora da lateral
        }}
      >
        <div className="assist-sheet">
          <div className="assist-head">
            <span className="assist-photo"><PersonagemAssistente /></span>
            <div className="assist-name">
              <h2 id="assist-title">Assistente</h2>
              {source && <p className="assist-source">{source}</p>}
            </div>
            <button type="button" className="assist-close" onClick={closeDrawer} aria-label="Fechar assistente">
              <MdClose />
            </button>
          </div>
          <div className="assist-scroll">
            {open && <Conteudo assistente={assistente} onNavigate={closeDrawer} />}
          </div>
        </div>
      </dialog>
    </>
  )
}
