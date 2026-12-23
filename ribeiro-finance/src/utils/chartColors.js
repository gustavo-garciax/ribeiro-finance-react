// Cores dos gráficos (os SVGs e o Recharts recebem cores em JS, não leem o CSS)
export const CHART_COLORS = {
  grid: 'rgba(255, 255, 255, 0.07)',
  axis: 'rgba(255, 255, 255, 0.2)',
  tick: '#aab1be',
  cursor: 'rgba(255, 255, 255, 0.04)',
  bar: '#4a74ff',
  surface: '#14171e',
  track: '#2a2f3a',
};

// Uma cor fixa para cada assunto da Visão geral. Conferidas entre si para
// quem tem daltonismo: ao trocar uma, confira de novo com as outras.
export const SERIES_COLORS = {
  saldo: '#4a74ff',
  entradas: '#169c86',
  gastos: '#e8622c',
  parcelas: '#d6489a',
};
