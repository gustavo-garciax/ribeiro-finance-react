// Assistente financeiro: tira dicas e respostas dos dados que já estão no app.
// Tudo é conta feita aqui, no navegador (sem React, para dar para testar).
// Não usa IA, não manda dados para fora e não indica investimentos.
import { formatCurrency, parseDate } from './formatters.js';
import { buildRows } from './parcelas.js';

const DAY = 24 * 60 * 60 * 1000;
const LATE_DATA = 48 * 60 * 60 * 1000; // a Pluggy coleta a cada 24 h; com 48 h algo atrasou
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const fullDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const monthLong = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

const LEVELS = ['urgente', 'atencao', 'dica', 'boa'];

const sum = (list) => Math.round(list.reduce((acc, n) => acc + n, 0) * 100) / 100;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// Dias de calendário entre duas datas (o arredondamento cobre horário de verão)
function daysUntil(due, today) {
  return Math.round((startOfDay(due) - startOfDay(today)) / DAY);
}

// ---------- Parcelas ----------

// Todas as parcelas em aberto, da mais próxima para a mais distante
export function openInstallments(plans, today) {
  return plans
    .flatMap((plan) => buildRows(plan, today)
      .filter((row) => !row.paid)
      .map((row) => ({
        planId: plan.id,
        name: plan.description,
        n: row.n,
        count: plan.installments,
        amount: row.amount,
        due: row.due,
        days: daysUntil(row.due, today),
      })))
    .sort((a, b) => a.due - b.due);
}

function whenLabel(item) {
  if (item.days < -1) return `venceu em ${dayMonth.format(item.due)}`;
  if (item.days === -1) return 'venceu ontem';
  if (item.days === 0) return 'vence hoje';
  if (item.days === 1) return 'vence amanhã';
  return `vence em ${dayMonth.format(item.due)}`;
}

const itemLabel = (item) => `${item.name} (${item.n}/${item.count})`;
const itemLine = (item) => `${itemLabel(item)}: ${formatCurrency(item.amount)}, ${whenLabel(item)}`;

// "A (1/4), B (2/2) e mais 3"
function nameList(items) {
  const names = items.slice(0, 2).map(itemLabel);
  const rest = items.length - names.length;
  if (rest > 0) return `${names.join(', ')} e mais ${rest}`;
  return names.join(' e ');
}

// ---------- Mês ----------

function inMonth(t, year, month, untilDay = 31) {
  const d = parseDate(t.date);
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() <= untilDay;
}

function totalsByCategory(expenses) {
  const totals = {};
  expenses.forEach((t) => {
    const cat = t.category || 'Outros';
    totals[cat] = (totals[cat] ?? 0) + Math.abs(t.amount);
  });
  return Object.entries(totals)
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .sort((a, b) => b.value - a.value);
}

export function monthNumbers(transactions, today) {
  const year = today.getFullYear();
  const month = today.getMonth();
  const current = transactions.filter((t) => inMonth(t, year, month));
  const expenses = current.filter((t) => t.type === 'expense');
  const spent = sum(expenses.map((t) => Math.abs(t.amount)));
  const income = sum(current.filter((t) => t.type === 'income').map((t) => Math.abs(t.amount)));

  // Mês passado só até o mesmo dia, para comparar períodos do mesmo tamanho.
  // Se o histórico começa no meio daquele mês, a comparação enganaria: fica sem.
  const prevStart = new Date(year, month - 1, 1);
  const oldest = transactions.reduce((min, t) => {
    const d = parseDate(t.date);
    return min === null || d < min ? d : min;
  }, null);
  let previous = null;
  if (oldest && oldest <= new Date(year, month - 1, 5)) {
    const prevExpenses = transactions.filter((t) => (
      t.type === 'expense' && inMonth(t, prevStart.getFullYear(), prevStart.getMonth(), today.getDate())
    ));
    previous = {
      name: monthLong.format(prevStart),
      spent: sum(prevExpenses.map((t) => Math.abs(t.amount))),
      categories: totalsByCategory(prevExpenses),
    };
  }

  return {
    name: monthLong.format(today),
    income,
    spent,
    left: Math.round((income - spent) * 100) / 100,
    expenses,
    categories: totalsByCategory(expenses),
    previous,
  };
}

// ---------- Metas ----------

// Quantos depósitos mensais cabem até o prazo (no mínimo 1)
function monthsUntil(deadline, today) {
  const months = (deadline.getFullYear() - today.getFullYear()) * 12
    + deadline.getMonth() - today.getMonth()
    - (deadline.getDate() < today.getDate() ? 1 : 0);
  return Math.max(months, 1);
}

// Situação de uma meta: quanto falta e quanto guardar por mês
export function goalStatus(goal, today) {
  const missing = Math.max(Math.round((goal.targetAmount - goal.currentAmount) * 100) / 100, 0);
  if (missing === 0) return { missing, done: true };
  if (!goal.deadline) return { missing, months: 12, perMonth: missing / 12, noDeadline: true };
  const deadline = parseDate(goal.deadline);
  if (deadline < startOfDay(today)) return { missing, deadline, expired: true };
  const months = monthsUntil(deadline, today);
  return { missing, deadline, months, perMonth: missing / months };
}

function goalText(goal, s) {
  if (s.done) return `${goal.name}: meta alcançada, com ${formatCurrency(goal.currentAmount)} guardados.`;
  if (s.expired) return `${goal.name}: o prazo era ${fullDate.format(s.deadline)} e faltam ${formatCurrency(s.missing)}.`;
  if (s.noDeadline) {
    return `${goal.name}: faltam ${formatCurrency(s.missing)}. Guardando ${formatCurrency(s.perMonth)} por mês, você chega lá em um ano.`;
  }
  return `${goal.name}: faltam ${formatCurrency(s.missing)}. Para chegar lá até ${fullDate.format(s.deadline)}, guarde ${formatCurrency(s.perMonth)} por mês.`;
}

// ---------- Dica do dia ----------

// Hábitos de controle, um por dia. Nada de investimento aqui.
export const HABITS = [
  'Antes de uma compra que não estava nos planos, espere 24 horas. Se a vontade passar, o dinheiro fica.',
  'Escolha um dia fixo da semana para olhar seus lançamentos. Cinco minutos já mostram o que saiu do controle.',
  'Guarde assim que o dinheiro entrar, e não o que sobrar no fim do mês.',
  'Confira suas assinaturas. Cancele as que você não usou no último mês.',
  'Antes de parcelar, some a parcela nova com as que você já tem na página Parcelas.',
  'Pague a fatura do cartão inteira sempre que der. O pagamento mínimo cobra juros sobre o resto.',
  'Dê um limite por semana para gastos do dia a dia. É mais fácil de seguir que um limite por mês.',
  'Anote também os gastos em dinheiro. Os pequenos somem da memória, mas não do bolso.',
  'Antes de ir ao mercado, faça uma lista e siga por ela.',
  'Separe um valor por mês para gastos que voltam todo ano, como IPVA, seguro e presentes.',
];

export function habitOfTheDay(today) {
  const day = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY);
  return HABITS[day % HABITS.length];
}

// ---------- Dicas ----------

/**
 * dados: { transactions, goals, balance, installmentPlans, bankSync }
 * Devolve [{ id, level, title, text, to, action }], das mais urgentes para as
 * mais leves. level: 'urgente' | 'atencao' | 'dica' | 'boa'
 */
export function buildTips(data, today, { hideBalance = false } = {}) {
  const { transactions, goals, balance, installmentPlans, bankSync } = data;
  const tips = [];
  const add = (level, id, title, text, to, action) => tips.push({ level, id, title, text, to, action });

  const open = openInstallments(installmentPlans, today);
  const month = monthNumbers(transactions, today);

  // --- Parcelas ---
  const late = open.filter((i) => i.days < 0);
  if (late.length > 0) {
    add(
      'urgente', 'parcelas-atrasadas',
      `${plural(late.length, 'parcela atrasada', 'parcelas atrasadas')}: ${formatCurrency(sum(late.map((i) => i.amount)))}`,
      `${nameList(late)}. Se já pagou, marque na página Parcelas.`,
      '/parcelas', 'Ver parcelas',
    );
  }

  const near = open.filter((i) => i.days === 0 || i.days === 1);
  if (near.length > 0) {
    const allToday = near.every((i) => i.days === 0);
    const allTomorrow = near.every((i) => i.days === 1);
    const when = allToday ? 'hoje' : allTomorrow ? 'amanhã' : 'até amanhã';
    add(
      'urgente', 'parcelas-perto',
      `${plural(near.length, 'parcela vence', 'parcelas vencem')} ${when}: ${formatCurrency(sum(near.map((i) => i.amount)))}`,
      `${nameList(near)}. Depois de pagar, marque na página Parcelas.`,
      '/parcelas', 'Ver parcelas',
    );
  }

  const next30 = open.filter((i) => i.days <= 30);
  const due30 = sum(next30.map((i) => i.amount));
  if (balance && due30 > balance.amount) {
    add(
      'atencao', 'saldo-nao-cobre',
      'O saldo não cobre as parcelas dos próximos 30 dias',
      hideBalance
        ? `Elas somam ${formatCurrency(due30)}, mais do que há hoje na conta.`
        : `Elas somam ${formatCurrency(due30)} e a conta tem ${formatCurrency(balance.amount)}. Faltam ${formatCurrency(due30 - balance.amount)}.`,
      '/parcelas', 'Ver parcelas',
    );
  }

  const week = open.filter((i) => i.days >= 2 && i.days <= 7);
  if (week.length > 0) {
    add(
      'dica', 'parcelas-semana',
      `${plural(week.length, 'parcela vence', 'parcelas vencem')} nos próximos 7 dias: ${formatCurrency(sum(week.map((i) => i.amount)))}`,
      week.length === 1
        ? `${itemLabel(week[0])}, ${whenLabel(week[0])}.`
        : `${nameList(week)}. A primeira ${whenLabel(week[0])}.`,
      '/parcelas', 'Ver parcelas',
    );
  }

  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const inNextMonth = open.filter((i) => (
    i.due.getFullYear() === nextMonth.getFullYear() && i.due.getMonth() === nextMonth.getMonth()
  ));
  if (inNextMonth.length > 0) {
    const total = sum(inNextMonth.map((i) => i.amount));
    const share = month.income > 0 ? (total / month.income) * 100 : null;
    const heavy = share !== null && share >= 30;
    const name = monthLong.format(nextMonth);
    let text = `Deixe esse valor separado antes de planejar os gastos de ${name}.`;
    if (share !== null && share >= 1) text = `É ${share.toFixed(0)}% do que entrou em ${month.name}. ${text}`;
    if (heavy) text += ' Evite parcelar mais nada por enquanto.';
    add(
      heavy ? 'atencao' : 'dica', 'parcelas-proximo-mes',
      `${name[0].toUpperCase()}${name.slice(1)} já tem ${formatCurrency(total)} em parcelas`,
      text, '/parcelas', 'Ver parcelas',
    );
  }

  // --- Mês ---
  // Sem entrada registrada não dá para saber se faltou dinheiro ou só faltou anotar
  if (month.income > 0 && month.left < 0) {
    add(
      'atencao', 'mes-no-vermelho',
      `Saiu mais do que entrou em ${month.name}`,
      `Entraram ${formatCurrency(month.income)} e saíram ${formatCurrency(month.spent)}, uma diferença de ${formatCurrency(-month.left)}.`,
      '/lancamentos', 'Ver lançamentos',
    );
  }

  let jumped = null; // categoria que já ganhou um aviso, para não repetir embaixo
  if (month.previous) {
    const jumps = month.categories
      .filter((c) => c.name !== 'Outros')
      .map((c) => ({ ...c, before: month.previous.categories.find((p) => p.name === c.name)?.value ?? 0 }))
      .filter((c) => c.before > 0 && c.value - c.before >= 50 && c.value >= c.before * 1.2)
      .sort((a, b) => (b.value - b.before) - (a.value - a.before));
    if (jumps.length > 0) {
      const [c] = jumps;
      jumped = c.name;
      add(
        'atencao', 'categoria-subiu',
        `${c.name} subiu ${(((c.value - c.before) / c.before) * 100).toFixed(0)}% neste mês`,
        `Foram ${formatCurrency(c.value)} até hoje. Em ${month.previous.name}, até o mesmo dia, eram ${formatCurrency(c.before)}.`,
        '/analises', 'Ver análises',
      );
    } else if (month.previous.spent > 0 && month.spent > 0 && month.spent <= month.previous.spent * 0.9) {
      add(
        'boa', 'gastou-menos',
        `Você gastou menos que em ${month.previous.name}`,
        `Foram ${formatCurrency(month.previous.spent - month.spent)} a menos até o mesmo dia do mês.`,
        '/analises', 'Ver análises',
      );
    }
  }

  // Categorias em que dá para cortar: contas essenciais ficam de fora
  const FIXED = ['Outros', 'Moradia', 'Saúde', 'Educação'];
  const top = month.categories.find((c) => !FIXED.includes(c.name));
  if (top && top.name !== jumped && top.value >= 100 && top.value >= month.spent * 0.25) {
    add(
      'dica', 'maior-categoria',
      `${top.name} levou ${((top.value / month.spent) * 100).toFixed(0)}% dos gastos de ${month.name}`,
      `Foram ${formatCurrency(top.value)}. Com 10% a menos, sobrariam ${formatCurrency(top.value * 0.1)}.`,
      '/analises', 'Ver análises',
    );
  }

  const others = month.expenses.filter((t) => !t.category || t.category === 'Outros');
  if (others.length >= 3) {
    add(
      'dica', 'sem-categoria',
      `${others.length} gastos do mês estão em Outros`,
      `Eles somam ${formatCurrency(sum(others.map((t) => Math.abs(t.amount))))}. Com a categoria certa, dá para ver para onde o dinheiro foi.`,
      '/lancamentos', 'Escolher categorias',
    );
  }

  // --- Metas ---
  goals.forEach((goal) => {
    const s = goalStatus(goal, today);
    if (s.done) {
      add('boa', `meta-${goal.id}`, `Meta alcançada: ${goal.name}`, `Você guardou ${formatCurrency(goal.currentAmount)}. Parabéns!`, '/metas', 'Ver metas');
    } else if (s.expired) {
      add('atencao', `meta-${goal.id}`, `O prazo da meta ${goal.name} passou`, `Era ${fullDate.format(s.deadline)} e faltam ${formatCurrency(s.missing)}.`, '/metas', 'Ver metas');
    } else {
      let text = s.noDeadline
        ? `Faltam ${formatCurrency(s.missing)}. Nesse ritmo, você chega lá em um ano.`
        : `Faltam ${formatCurrency(s.missing)} até ${fullDate.format(s.deadline)}.`;
      if (month.left > 0) {
        text += month.left >= s.perMonth
          ? ` O que sobrou até agora em ${month.name} já cobre esse valor.`
          : ` Até agora sobraram ${formatCurrency(month.left)} em ${month.name}.`;
      }
      add('dica', `meta-${goal.id}`, `Guarde ${formatCurrency(s.perMonth)} por mês para ${goal.name}`, text, '/metas', 'Ver metas');
    }
  });

  // --- Dados velhos: as dicas acima podem estar atrasadas ---
  if (bankSync?.bankCollectedAt && today - new Date(bankSync.bankCollectedAt) > LATE_DATA) {
    add(
      'atencao', 'dados-antigos',
      `Os dados do Bradesco são de ${dayMonth.format(new Date(bankSync.bankCollectedAt))}`,
      'O que aconteceu na conta depois disso ainda não entra nestas dicas.',
      '/', 'Ver o Bradesco',
    );
  }

  return tips
    .map((tip, order) => ({ tip, order }))
    .sort((a, b) => LEVELS.indexOf(a.tip.level) - LEVELS.indexOf(b.tip.level) || a.order - b.order)
    .map(({ tip }) => tip);
}

// ---------- Perguntas ----------

export const QUESTIONS = [
  { id: 'gastar', label: 'Quanto posso gastar?' },
  { id: 'vence', label: 'O que vence agora?' },
  { id: 'onde', label: 'Onde gastei mais?' },
  { id: 'metas', label: 'Como estão minhas metas?' },
  { id: 'mes', label: 'Como está o mês?' },
];

/** Devolve { title, lines } para uma das perguntas acima. */
export function answer(questionId, data, today, { hideBalance = false } = {}) {
  const { transactions, goals, balance, installmentPlans } = data;

  switch (questionId) {
    case 'gastar': {
      if (!balance) {
        return { title: 'Ainda não sei o seu saldo', lines: ['Toque em Atualizar na Visão geral para trazer o saldo do Bradesco.'] };
      }
      if (hideBalance) {
        return { title: 'Seu saldo está oculto', lines: ['Mostre o saldo na Visão geral para eu fazer essa conta.'] };
      }
      const items = openInstallments(installmentPlans, today).filter((i) => i.days <= 30);
      const due = sum(items.map((i) => i.amount));
      const free = Math.round((balance.amount - due) * 100) / 100;
      return {
        title: free > 0 ? `${formatCurrency(free)} livres` : 'Nada livre por enquanto',
        lines: [
          `Saldo no Bradesco: ${formatCurrency(balance.amount)}`,
          items.length > 0
            ? `Parcelas dos próximos 30 dias, com as atrasadas: ${formatCurrency(due)}`
            : 'Nenhuma parcela vence nos próximos 30 dias',
          'Contas que não estão em Parcelas, como aluguel e fatura do cartão, ainda saem desse valor.',
        ],
      };
    }

    case 'vence': {
      const items = openInstallments(installmentPlans, today);
      const soon = items.filter((i) => i.days <= 30);
      if (items.length === 0) return { title: 'Nenhuma parcela em aberto', lines: [] };
      if (soon.length === 0) {
        return { title: 'Nada vence nos próximos 30 dias', lines: [`A próxima é ${itemLine(items[0])}`] };
      }
      return {
        title: `${plural(soon.length, 'parcela', 'parcelas')} até ${dayMonth.format(soon[soon.length - 1].due)}: ${formatCurrency(sum(soon.map((i) => i.amount)))}`,
        lines: soon.map(itemLine),
      };
    }

    case 'onde': {
      const month = monthNumbers(transactions, today);
      if (month.categories.length === 0) return { title: `Nenhum gasto em ${month.name}`, lines: [] };
      const [first] = month.categories;
      return {
        title: `${first.name}, com ${formatCurrency(first.value)}`,
        lines: month.categories.slice(0, 4).map((c) => (
          `${c.name}: ${formatCurrency(c.value)} (${((c.value / month.spent) * 100).toFixed(0)}% de ${month.name})`
        )),
      };
    }

    case 'metas': {
      if (goals.length === 0) return { title: 'Você ainda não tem metas', lines: ['Crie a primeira na página Metas.'] };
      const reached = goals.filter((g) => goalStatus(g, today).done).length;
      return {
        title: `${plural(reached, 'meta alcançada', 'metas alcançadas')} de ${goals.length}`,
        lines: goals.map((g) => goalText(g, goalStatus(g, today))),
      };
    }

    case 'mes': {
      const month = monthNumbers(transactions, today);
      if (month.income === 0 && month.spent === 0) return { title: `Nenhuma transação em ${month.name}`, lines: [] };
      const lines = [
        `Entrou: ${formatCurrency(month.income)}`,
        `Saiu: ${formatCurrency(month.spent)}`,
      ];
      if (month.previous) {
        lines.push(`Em ${month.previous.name}, até o mesmo dia, tinham saído ${formatCurrency(month.previous.spent)}`);
      }
      return {
        title: month.left >= 0
          ? `Sobraram ${formatCurrency(month.left)} até agora`
          : `Faltaram ${formatCurrency(-month.left)} até agora`,
        lines,
      };
    }

    default:
      return null;
  }
}
