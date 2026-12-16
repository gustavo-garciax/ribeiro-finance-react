import { useEffect, useRef, useState } from 'react'
import { MdBackspace, MdClose, MdDragIndicator } from 'react-icons/md'
import { PERCENT_MODES, calculatePercent, cleanNumber, parseNumberBR } from '../utils/percentage'
import './Calculator.css'

const MAX_DIGITS = 15
const MARGIN = 8 // distância mínima da borda da tela ao arrastar

// ---------- Lógica (sem eval) ----------

// Resolve a conta respeitando a ordem: × e ÷ antes de + e −
function evaluate(list) {
  const stack = [list[0]]
  for (let i = 1; i < list.length; i += 2) {
    const op = list[i]
    const n = list[i + 1]
    if (op === '×') stack[stack.length - 1] *= n
    else if (op === '÷') stack[stack.length - 1] /= n
    else stack.push(op === '−' ? -n : n)
  }
  const result = stack.reduce((a, b) => a + b, 0)
  // Evita 0,1 + 0,2 = 0,30000000000000004 e também 350.000,35 × 12 = 4.200.004,199999999
  return cleanNumber(result)
}

// Número -> texto sem notação científica e com até 10 casas: 1e-7 -> "0.0000001"
function toPlain(n) {
  return (n + 0).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })
}

// "1234.5" -> "1.234,5" (mantém vírgula e zeros que a pessoa ainda está digitando)
function formatInput(str) {
  if (str === '' || str === '-') return str || '0'
  const negative = str.startsWith('-')
  const [int, dec] = (negative ? str.slice(1) : str).split('.')
  const intFmt = Number(int || '0').toLocaleString('pt-BR')
  return `${negative ? '-' : ''}${intFmt}${dec !== undefined ? ',' + dec : ''}`
}

function formatNumber(n) {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 10 })
}

const KEYS = [
  { label: 'C', type: 'clear', className: 'calc-key--fn', aria: 'Limpar' },
  { label: <MdBackspace />, type: 'back', className: 'calc-key--fn', aria: 'Apagar último dígito' },
  { label: '%', type: 'percent', className: 'calc-key--fn', aria: 'Porcentagem' },
  { label: '÷', type: 'op', className: 'calc-key--op', aria: 'Dividir' },
  { label: '7', type: 'digit' }, { label: '8', type: 'digit' }, { label: '9', type: 'digit' },
  { label: '×', type: 'op', className: 'calc-key--op', aria: 'Multiplicar' },
  { label: '4', type: 'digit' }, { label: '5', type: 'digit' }, { label: '6', type: 'digit' },
  { label: '−', type: 'op', className: 'calc-key--op', aria: 'Subtrair' },
  { label: '1', type: 'digit' }, { label: '2', type: 'digit' }, { label: '3', type: 'digit' },
  { label: '+', type: 'op', className: 'calc-key--op', aria: 'Somar' },
  { label: '0', type: 'digit', className: 'calc-key--wide' },
  { label: ',', type: 'decimal', aria: 'Vírgula' },
  { label: '=', type: 'equals', className: 'calc-key--equals', aria: 'Igual' },
]

/**
 * Calculadora flutuante. Arraste pelo topo para mudar de lugar.
 * Também aceita o teclado: números, + - * /, Enter, Backspace, Esc.
 */
export default function Calculator({ onClose }) {
  const [tokens, setTokens] = useState([]) // ex.: [1250, '+', 300, '×']
  const [current, setCurrent] = useState('') // número sendo digitado (com ponto)
  const [history, setHistory] = useState('') // conta anterior, ex.: "1.250 + 300 ="
  const [justEvaluated, setJustEvaluated] = useState(false)
  const [error, setError] = useState(false)
  const [pos, setPos] = useState(null) // null = posição padrão (lado direito)
  const [tab, setTab] = useState('calc') // 'calc' ou 'percent'
  const [percentMode, setPercentMode] = useState('de')
  const [percentA, setPercentA] = useState('')
  const [percentB, setPercentB] = useState('')

  const panelRef = useRef(null)
  const dragRef = useRef(null)

  // ---------- Ações ----------

  const reset = () => {
    setTokens([])
    setCurrent('')
    setHistory('')
    setJustEvaluated(false)
    setError(false)
  }

  const inputDigit = (d) => {
    if (error || justEvaluated) {
      reset()
      setCurrent(d)
      return
    }
    if (current.replace(/[-.]/g, '').length >= MAX_DIGITS) return
    setCurrent(current === '0' ? d : current + d)
  }

  const inputDecimal = () => {
    if (error || justEvaluated) {
      reset()
      setCurrent('0.')
      return
    }
    if (current.includes('.')) return
    setCurrent((current || '0') + '.')
  }

  const inputOperator = (op) => {
    if (error) return
    setJustEvaluated(false)
    setHistory('')

    if (current === '' || current === '-') {
      if (tokens.length === 0) return
      // troca o operador se a pessoa apertar outro em seguida
      setTokens([...tokens.slice(0, -1), op])
      return
    }
    setTokens([...tokens, Number(current), op])
    setCurrent('')
  }

  const calculate = () => {
    if (error) return
    let list = [...tokens]
    if (current !== '' && current !== '-') list.push(Number(current))
    else if (typeof list[list.length - 1] === 'string') list = list.slice(0, -1)
    if (list.length < 3) return

    const result = evaluate(list)
    const expression = list
      .map((t) => (typeof t === 'number' ? formatNumber(t) : t))
      .join(' ')

    setTokens([])
    setJustEvaluated(true)
    if (!Number.isFinite(result)) {
      setHistory(`${expression} =`)
      setCurrent('')
      setError(true)
      return
    }
    setHistory(`${expression} =`)
    setCurrent(toPlain(result))
  }

  const backspace = () => {
    if (error || justEvaluated) {
      reset()
      return
    }
    if (current !== '') {
      setCurrent(current.slice(0, -1))
      return
    }
    // sem número em digitação: volta para o número anterior
    if (tokens.length >= 2) {
      const prev = tokens[tokens.length - 2]
      setTokens(tokens.slice(0, -2))
      setCurrent(toPlain(prev))
    }
  }

  // Igual ao celular: 200 + 10% = 220 e 200 − 10% = 180 (o % vira parte do valor anterior).
  // Com × e ÷ é só dividir por 100: 200 × 10% = 20.
  const percent = () => {
    if (error || current === '' || current === '-') return
    const value = Number(current)
    const lastOp = tokens[tokens.length - 1]
    let result = value / 100
    if ((lastOp === '+' || lastOp === '−') && tokens.length >= 2) {
      result = (evaluate(tokens.slice(0, -1)) * value) / 100
    }
    setCurrent(toPlain(cleanNumber(result)))
    setJustEvaluated(false)
  }

  // Leva o resultado da aba Porcentagem para a calculadora
  const applyPercentResult = (value) => {
    if (error || justEvaluated) {
      reset()
    }
    setCurrent(toPlain(value))
    setTab('calc')
  }

  const press = (key) => {
    switch (key.type) {
      case 'digit': return inputDigit(key.label)
      case 'decimal': return inputDecimal()
      case 'op': return inputOperator(key.label)
      case 'equals': return calculate()
      case 'clear': return reset()
      case 'back': return backspace()
      case 'percent': return percent()
      default:
    }
  }

  // ---------- Teclado ----------

  // Guardamos a função mais recente num ref para o listener não ficar velho
  const pressRef = useRef(press)
  const tabRef = useRef(tab)
  useEffect(() => {
    pressRef.current = press
    tabRef.current = tab
  })

  useEffect(() => {
    const onKey = (e) => {
      // Não atrapalha quem está digitando num campo do formulário
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        onClose()
        return
      }
      // Na aba Porcentagem, as teclas não mexem na conta escondida
      if (tabRef.current !== 'calc') return

      const map = { '+': '+', '-': '−', '*': '×', 'x': '×', '/': '÷' }
      let key = null
      if (/^[0-9]$/.test(e.key)) key = { type: 'digit', label: e.key }
      else if (e.key === ',' || e.key === '.') key = { type: 'decimal' }
      else if (map[e.key]) key = { type: 'op', label: map[e.key] }
      else if (e.key === 'Enter' || e.key === '=') key = { type: 'equals' }
      else if (e.key === 'Backspace') key = { type: 'back' }
      else if (e.key === 'Delete') key = { type: 'clear' }
      else if (e.key === '%') key = { type: 'percent' }
      if (!key) return

      // Enter num botão ou link em foco já "clica" nele; não calcula por cima.
      // Exceção: as teclas da própria calculadora. Depois de clicar no "+" com o mouse,
      // ele fica em foco, e o Enter tem que dar o resultado, não somar de novo.
      const isCalcKey = e.target?.classList?.contains('calc-key')
      if (e.key === 'Enter' && (tag === 'BUTTON' || tag === 'A') && !isCalcKey) return
      e.preventDefault()
      pressRef.current(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // ---------- Arrastar ----------

  const clampToViewport = (x, y) => {
    const panel = panelRef.current
    if (!panel) return { x, y }
    const maxX = window.innerWidth - panel.offsetWidth - MARGIN
    const maxY = window.innerHeight - panel.offsetHeight - MARGIN
    return {
      x: Math.min(Math.max(x, MARGIN), Math.max(maxX, MARGIN)),
      y: Math.min(Math.max(y, MARGIN), Math.max(maxY, MARGIN)),
    }
  }

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button')) return
    const rect = panelRef.current.getBoundingClientRect()
    dragRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e) => {
    if (!dragRef.current) return
    setPos(clampToViewport(e.clientX - dragRef.current.dx, e.clientY - dragRef.current.dy))
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  // Se a janela diminuir, a calculadora não fica fora da tela
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clampToViewport(p.x, p.y) : p))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Ao abrir, o foco vai para a calculadora (para o teclado funcionar direto)
  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  // ---------- Tela ----------

  let display = '0'
  if (error) display = 'Erro'
  else if (current !== '') display = formatInput(current)
  else if (tokens.length > 0) display = formatNumber(tokens[tokens.length - 2])

  const expression = justEvaluated || error
    ? history
    : tokens.map((t) => (typeof t === 'number' ? formatNumber(t) : t)).join(' ')

  return (
    <section
      ref={panelRef}
      className={`calc ${pos ? 'calc--moved' : ''}`}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
      role="dialog"
      aria-label="Calculadora"
      tabIndex={-1}
    >
      <header
        className="calc-bar"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        title="Arraste para mover"
      >
        <MdDragIndicator className="calc-grip" aria-hidden="true" />
        <span className="calc-title">Calculadora</span>
        <button type="button" className="calc-close" onClick={onClose} aria-label="Fechar calculadora">
          <MdClose />
        </button>
      </header>

      <div className="calc-tabs" role="tablist" aria-label="Modo da calculadora">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'calc'}
          className={`calc-tab ${tab === 'calc' ? 'calc-tab--active' : ''}`}
          onClick={() => setTab('calc')}
        >
          Calculadora
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'percent'}
          className={`calc-tab ${tab === 'percent' ? 'calc-tab--active' : ''}`}
          onClick={() => setTab('percent')}
        >
          Porcentagem
        </button>
      </div>

      {tab === 'calc' ? (
        <>
          <div className="calc-screen" aria-live="polite">
            <div className="calc-expression">{expression || ' '}</div>
            <div className={`calc-display ${error ? 'calc-display--error' : ''}`}>{display}</div>
          </div>

          <div className="calc-keys">
            {KEYS.map((key, i) => (
              <button
                key={i}
                type="button"
                className={`calc-key ${key.className ?? ''}`}
                onClick={() => press(key)}
                aria-label={key.aria}
              >
                {key.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <PercentPanel
          mode={percentMode}
          onModeChange={setPercentMode}
          a={percentA}
          b={percentB}
          onAChange={setPercentA}
          onBChange={setPercentB}
          onUseResult={applyPercentResult}
        />
      )}
    </section>
  )
}

// ---------- Aba Porcentagem ----------

function PercentPanel({ mode, onModeChange, a, b, onAChange, onBChange, onUseResult }) {
  const config = PERCENT_MODES.find((m) => m.id === mode) ?? PERCENT_MODES[0]
  const numA = parseNumberBR(a)
  const numB = parseNumberBR(b)
  const invalid = (a.trim() !== '' && numA === null) || (b.trim() !== '' && numB === null)
  const result = invalid ? null : calculatePercent(config.id, numA, numB)
  const ready = Boolean(result) && result.error === undefined

  let display = '0'
  let detail = 'Preencha os dois campos'
  let isError = false
  if (invalid) {
    display = 'Erro'
    detail = 'Use só números, por exemplo 1.250,50'
    isError = true
  } else if (result?.error) {
    display = 'Erro'
    detail = result.error
    isError = true
  } else if (result) {
    display = result.text
    detail = result.detail
  }

  return (
    <div className="calc-percent">
      <label className="calc-field">
        <span className="calc-field__label">Tipo de conta</span>
        <select className="calc-input" value={config.id} onChange={(e) => onModeChange(e.target.value)}>
          {PERCENT_MODES.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>

      <div className="calc-percent__fields">
        <label className="calc-field">
          <span className="calc-field__label">{config.first}</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={a}
            onChange={(e) => onAChange(e.target.value)}
          />
        </label>
        <label className="calc-field">
          <span className="calc-field__label">{config.second}</span>
          <input
            className="calc-input"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={b}
            onChange={(e) => onBChange(e.target.value)}
          />
        </label>
      </div>

      <div className="calc-screen calc-percent__screen" aria-live="polite">
        <div className="calc-expression" title={detail}>{detail}</div>
        <div className={`calc-display ${isError ? 'calc-display--error' : ''}`}>{display}</div>
      </div>

      <button
        type="button"
        className="calc-key calc-key--equals calc-percent__use"
        disabled={!ready}
        onClick={() => onUseResult(result.value)}
      >
        Usar na calculadora
      </button>
    </div>
  )
}
