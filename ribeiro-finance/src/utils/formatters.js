/**
 * Converte uma data em Date no fuso local.
 * "2026-12-05" vira 5 de dezembro à meia-noite local. Com `new Date("2026-12-05")`
 * a string seria lida como UTC e, no Brasil, viraria 4 de dezembro às 21h.
 */
export function parseDate(value) {
  if (typeof value === 'string') {
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return new Date(value);
}

/**
 * Formata um valor numérico como moeda brasileira (Real).
 * Exemplo: 1234.56 → "R$ 1.234,56"
 */
export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

/**
 * Formata uma string de data para o padrão brasileiro "dd/mm/yyyy".
 */
export function formatDate(dateString) {
  const date = parseDate(dateString);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Formata uma string de data no formato curto "dd/mm/yyyy".
 */
export function formatDateShort(dateString) {
  const date = parseDate(dateString);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Retorna o nome abreviado do mês em português.
 * @param {number} monthIndex - Índice do mês (0 = Janeiro, 11 = Dezembro)
 */
export function getMonthName(monthIndex) {
  const months = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
  ];
  return months[monthIndex] || '';
}

/**
 * Gera um ID único baseado em timestamp + random.
 */
export function generateId() {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

// Mapeamento de categorias para ícones (Lucide icon names)
const CATEGORY_ICONS = {
  'Alimentação': 'utensils',
  'Moradia': 'home',
  'Transporte': 'car',
  'Saúde': 'heart-pulse',
  'Lazer': 'gamepad-2',
  'Educação': 'graduation-cap',
  'Outros': 'ellipsis',
};

/**
 * Retorna o nome do ícone para uma categoria.
 * @param {string} categoryName - Nome da categoria
 */
export function getCategoryIcon(categoryName) {
  return CATEGORY_ICONS[categoryName] || 'ellipsis';
}

// Mapeamento de categorias para cores
const CATEGORY_COLORS = {
  'Alimentação': '#F97316',
  'Moradia': '#3B82F6',
  'Transporte': '#8B5CF6',
  'Saúde': '#EC4899',
  'Lazer': '#10B981',
  'Educação': '#06B6D4',
  'Outros': '#94A3B8',
};

/**
 * Retorna a cor associada a uma categoria.
 * @param {string} categoryName - Nome da categoria
 */
export function getCategoryColor(categoryName) {
  return CATEGORY_COLORS[categoryName] || '#94A3B8';
}
