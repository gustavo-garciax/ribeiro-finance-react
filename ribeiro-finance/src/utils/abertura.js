// Ao abrir o app, a primeira tela é sempre a Visão geral ("/").
// "Abrir" é entrar pelo endereço, atalho ou aba nova, ou voltar depois de um
// bom tempo fora. Recarregar no meio do uso mantém a página em que a pessoa está.

export const TEMPO_FORA = 30 * 60 * 1000 // 30 minutos

const CHAVE = 'ribeiro-finance:saiu-em'

/**
 * Diz se este carregamento da página é uma abertura do app.
 * tipo: 'navigate' | 'reload' | 'back_forward' (Navigation Timing).
 * saiuEm: quando o app saiu da tela pela última vez nesta aba, ou null.
 */
export function ehAbertura({ tipo, saiuEm, agora }) {
  if (tipo !== 'reload' && tipo !== 'back_forward') return true
  return ficouFora(saiuEm, agora)
}

export function ficouFora(saiuEm, agora) {
  return Number.isFinite(saiuEm) && agora - saiuEm >= TEMPO_FORA
}

function lerSaida() {
  try {
    const valor = window.sessionStorage.getItem(CHAVE)
    return valor === null ? null : Number(valor)
  } catch {
    return null
  }
}

function anotarSaida() {
  try {
    window.sessionStorage.setItem(CHAVE, String(Date.now()))
  } catch {
    // sem sessionStorage: só não dá para saber quanto tempo ficou fora
  }
}

// Lê e apaga: a anotação vale só para a volta seguinte
function pegarSaida() {
  const saiuEm = lerSaida()
  try {
    window.sessionStorage.removeItem(CHAVE)
  } catch {
    // idem
  }
  return saiuEm
}

/** Roda antes do primeiro desenho da tela, para não piscar a página antiga. */
export function abrirNaVisaoGeral() {
  const saiuEm = pegarSaida()
  const { pathname } = window.location
  if (pathname === '/' || pathname === '/login') return

  const tipo = window.performance.getEntriesByType?.('navigation')[0]?.type
  if (ehAbertura({ tipo, saiuEm, agora: Date.now() })) {
    window.history.replaceState(null, '', '/')
  }
}

// Não tira a pessoa da página se ela deixou algo pela metade
function temAlgoPelaMetade() {
  if (/^\/(adicionar|editar)/.test(window.location.pathname)) return true
  if (document.querySelector('.modal-form, dialog[open]')) return true
  const campos = document.querySelectorAll(
    '.main-content input:is([type="text"], [type="search"], [type="number"], :not([type])), .main-content textarea'
  )
  // "0" é o valor inicial de alguns campos de número, não algo digitado
  return [...campos].some((campo) => !['', '0'].includes(campo.value.trim()))
}

/**
 * No celular a aba costuma ficar aberta em segundo plano: voltar a ela depois
 * de um bom tempo também conta como abrir. Devolve a função que desliga o aviso.
 */
export function aoVoltarDepoisDeUmTempo(irParaVisaoGeral) {
  const conferir = () => {
    if (document.visibilityState === 'hidden') {
      anotarSaida()
    } else if (ficouFora(pegarSaida(), Date.now()) && !temAlgoPelaMetade()) {
      irParaVisaoGeral()
    }
  }
  document.addEventListener('visibilitychange', conferir)
  return () => document.removeEventListener('visibilitychange', conferir)
}
