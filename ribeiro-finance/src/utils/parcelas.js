// Contas das parcelas (sem React, para dar para testar).
// A página Parcelas e o assistente usam as mesmas funções, para nunca
// mostrarem datas ou valores diferentes.

// Divide o total em n parcelas iguais; os centavos que sobram vão para a última
export function splitAmount(total, n) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const last = cents - base * (n - 1);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? last : base) / 100);
}

// Mesmo dia nos meses seguintes. Dia 31 vira o último dia em meses mais curtos.
export function addMonths(iso, k) {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(y, m - 1 + k, 1);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d, daysInMonth));
}

// Monta as linhas da tabela de um parcelamento
export function buildRows(plan, now = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const amounts = splitAmount(plan.totalAmount, plan.installments);
  return amounts.map((amount, i) => {
    const due = addMonths(plan.firstDue, i);
    const paid = i < plan.paidCount;
    const current = i === plan.paidCount;
    const overdue = !paid && due < today;
    let status = 'Pendente';
    if (paid) status = 'Paga';
    else if (overdue) status = 'Atrasada';
    else if (current) status = 'Atual';
    return { n: i + 1, due, amount, paid, current, overdue, status };
  });
}
