import { useSyncExternalStore } from 'react';

// "Ocultar saldo" vale para a tela toda: o número grande e o assistente
// leem daqui. Lembra a escolha para a próxima visita.
const HIDE_KEY = 'ribeirofinance:ocultar-saldo';
const listeners = new Set();

function read() {
  try {
    return window.localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

let hidden = read();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function toggle() {
  hidden = !hidden;
  try {
    window.localStorage.setItem(HIDE_KEY, hidden ? '1' : '0');
  } catch {
    // sem localStorage (modo privado): só não lembra na próxima visita
  }
  listeners.forEach((listener) => listener());
}

/** Devolve [oculto, alternar] */
export function useSaldoOculto() {
  const value = useSyncExternalStore(subscribe, () => hidden);
  return [value, toggle];
}
