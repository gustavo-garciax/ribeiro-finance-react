import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MdArrowForward, MdClose, MdOutlineLightbulb } from 'react-icons/md'
import { useFinance } from '../contexts/useFinance'
import { QUESTIONS, answer, buildTips, habitOfTheDay } from '../utils/assistente'
import { useSaldoOculto } from '../utils/saldoOculto'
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

// O miolo é o mesmo no painel da Visão geral e na janela das outras páginas
function Conteudo({ assistente, onNavigate }) {
  const { data, tips, today, hideBalance, loading, error } = assistente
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
              {tip.to !== '/' && (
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
  return `Com os dados do banco de ${dayMonthTime.format(new Date(bankSync.bankCollectedAt))}`
}

/** Painel fixo na Visão geral */
export function AssistentePainel() {
  const assistente = useAssistente()
  const source = lastData(assistente.data.bankSync)

  return (
    <section className="panel assist-panel" aria-labelledby="assist-title">
      <div className="assist-head">
        <h2 id="assist-title" className="panel-title">
          <MdOutlineLightbulb aria-hidden="true" /> Assistente
        </h2>
        {source && <p className="assist-source">{source}</p>}
      </div>
      <Conteudo assistente={assistente} />
    </section>
  )
}

/** Botão que acompanha as outras páginas. Na Visão geral o painel já está na tela. */
export function AssistenteFlutuante() {
  const { pathname } = useLocation()
  if (pathname === '/') return null
  return <Janela />
}

function Janela() {
  const assistente = useAssistente()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef(null)
  const alerts = assistente.tips.filter((t) => t.level === 'urgente' || t.level === 'atencao').length
  const alertLabel = alerts > 0 ? `, ${alerts} ${alerts === 1 ? 'aviso' : 'avisos'}` : ''

  // Fecha com Esc e devolve o foco para o botão
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      {open && (
        <section id="assist-window" className="assist-window" aria-label="Assistente">
          <div className="assist-head">
            <h2 className="panel-title"><MdOutlineLightbulb aria-hidden="true" /> Assistente</h2>
            <button type="button" className="assist-close" onClick={() => setOpen(false)} aria-label="Fechar assistente">
              <MdClose />
            </button>
          </div>
          <div className="assist-scroll">
            <Conteudo assistente={assistente} onNavigate={() => setOpen(false)} />
          </div>
        </section>
      )}

      <button
        ref={buttonRef}
        type="button"
        className="assist-button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="assist-window"
        aria-label={`${open ? 'Fechar' : 'Abrir'} assistente${alertLabel}`}
        title="Assistente"
      >
        {open ? <MdClose /> : <MdOutlineLightbulb />}
        {!open && alerts > 0 && <span className="assist-badge" aria-hidden="true">{alerts}</span>}
      </button>
    </>
  )
}
