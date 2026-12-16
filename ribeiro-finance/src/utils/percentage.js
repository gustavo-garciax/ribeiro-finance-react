// Contas de porcentagem da calculadora (sem React, para dar para testar).

/** Tira o "lixo" de ponto flutuante: 4200004.199999999 -> 4200004.2 */
export function cleanNumber(n) {
  return Number.isFinite(n) ? Number(n.toPrecision(15)) : n
}

/**
 * Lê um número digitado do jeito brasileiro.
 * "1.234,56" -> 1234.56 | "1234,56" -> 1234.56 | "1.234" -> 1234 | "12.5" -> 12.5
 * Campo vazio ou texto inválido -> null
 */
export function parseNumberBR(text) {
  let s = String(text ?? '').trim().replace(/\s/g, '').replace(/^R\$/i, '').replace(/%$/, '')
  if (s === '' || s === '-' || s === ',') return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '') // 1.234 = mil duzentos...
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null
  return Number(s)
}

export const PERCENT_MODES = [
  { id: 'de', label: 'Quanto é X% de um valor', first: 'Porcentagem (%)', second: 'Valor' },
  { id: 'quanto', label: 'Quantos % um valor é de outro', first: 'Parte', second: 'Total' },
  { id: 'aumento', label: 'Valor com aumento de X%', first: 'Valor', second: 'Aumento (%)' },
  { id: 'desconto', label: 'Valor com desconto de X%', first: 'Valor', second: 'Desconto (%)' },
  { id: 'variacao', label: 'Variação % entre dois valores', first: 'Valor inicial', second: 'Valor final' },
]

export function formatBR(n, maxDecimals = 4) {
  return cleanNumber(n + 0).toLocaleString('pt-BR', { maximumFractionDigits: maxDecimals })
}

/**
 * Faz a conta escolhida. a e b são números (ou null se o campo estiver vazio).
 * Devolve { value, text, detail } ou { error } ou null (falta preencher).
 */
export function calculatePercent(mode, a, b) {
  if (a === null || b === null) return null
  const f = (n) => formatBR(n)

  switch (mode) {
    case 'de': {
      const value = cleanNumber((a / 100) * b)
      return { value, text: f(value), detail: `${f(a)}% de ${f(b)} = ${f(value)}` }
    }
    case 'quanto': {
      if (b === 0) return { error: 'O total não pode ser zero' }
      const value = cleanNumber((a / b) * 100)
      return { value, text: `${f(value)}%`, detail: `${f(a)} é ${f(value)}% de ${f(b)}` }
    }
    case 'aumento': {
      const diff = cleanNumber((a * b) / 100)
      const value = cleanNumber(a + diff)
      return { value, text: f(value), detail: `${f(a)} + ${f(b)}% = ${f(value)} (aumento de ${f(diff)})` }
    }
    case 'desconto': {
      const diff = cleanNumber((a * b) / 100)
      const value = cleanNumber(a - diff)
      return { value, text: f(value), detail: `${f(a)} − ${f(b)}% = ${f(value)} (desconto de ${f(diff)})` }
    }
    case 'variacao': {
      if (a === 0) return { error: 'O valor inicial não pode ser zero' }
      const value = cleanNumber(((b - a) / Math.abs(a)) * 100)
      const sign = value > 0 ? '+' : ''
      const word = value > 0 ? 'subiu' : value < 0 ? 'caiu' : 'ficou igual'
      return {
        value,
        text: `${sign}${f(value)}%`,
        detail: value === 0 ? `De ${f(a)} para ${f(b)}: ficou igual` : `De ${f(a)} para ${f(b)}: ${word} ${f(Math.abs(value))}%`,
      }
    }
    default:
      return null
  }
}
