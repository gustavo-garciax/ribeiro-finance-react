// =====================================================================
// Trocar de conexão sem duplicar
//
// Cada conexão da Pluggy dá IDs próprios para as mesmas transações do banco.
// Se a conexão em uso mudar, tudo chega com ID novo e entraria de novo no app.
// Aqui cada transação "nova" é comparada com as já salvas cujo ID sumiu da
// resposta. Se for a mesma, a linha salva só troca de ID: a categoria que você
// escolheu continua e nada entra em dobro.
//
// Este arquivo só compara. Não lê nem grava nada.
// =====================================================================

export type Saved = {
  external_id: string;
  date: string; // AAAA-MM-DD
  amount: number | string; // "numeric" do Postgres pode vir como texto
  type: string;
  description: string | null;
  account_name: string | null;
  match_key: string | null;
  status: string | null;
  category: string | null;
};

export type Incoming = Omit<Saved, 'category'>;

const cents = (v: number | string) => Math.round(Number(v) * 100);

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

function clearedAfter(pending: string, posted: string): boolean {
  const days = daysBetween(pending, posted);
  return days >= -1 && days <= 5;
}

const sameMoney = (s: Saved, n: Incoming) => s.type === n.type && cents(s.amount) === cents(n.amount);

function sameStore(s: Saved, n: Incoming): boolean {
  return s.description === n.description || (!!s.match_key && s.match_key === n.match_key);
}

// As duas conexões podem dar nomes diferentes para a mesma conta. Um nome salvo
// que sumiu é ligado a um nome nunca visto só quando os lançamentos coincidem
// (dia, valor e tipo): 3 ou mais, ou todos, se houver menos de 3.
function renamedAccounts(orphans: Saved[], saved: Saved[], incoming: Incoming[]): Map<string, string> {
  const savedNames = new Set(saved.map((s) => s.account_name ?? ''));
  const incomingNames = new Set(incoming.map((n) => n.account_name ?? ''));
  const gone = [...savedNames].filter((name) => !incomingNames.has(name));
  const unseen = [...incomingNames].filter((name) => !savedNames.has(name));

  const options: { from: string; to: string; hits: number }[] = [];
  for (const from of gone) {
    const mine = orphans.filter((s) => (s.account_name ?? '') === from);
    for (const to of unseen) {
      const free = incoming.filter((n) => (n.account_name ?? '') === to);
      let hits = 0;
      for (const s of mine) {
        const i = free.findIndex((n) => n.date === s.date && sameMoney(s, n));
        if (i >= 0) {
          free.splice(i, 1);
          hits += 1;
        }
      }
      if (hits > 0 && hits >= Math.min(3, mine.length)) options.push({ from, to, hits });
    }
  }

  const map = new Map<string, string>();
  for (const o of options.sort((a, b) => b.hits - a.hits)) {
    if (!map.has(o.from) && ![...map.values()].includes(o.to)) map.set(o.from, o.to);
  }
  return map;
}

// Devolve ID novo → linha salva que é a mesma transação.
// saved: as linhas do banco do mesmo período. incoming: tudo o que a Pluggy mandou.
export function matchMovedTransactions(saved: Saved[], incoming: Incoming[]): Map<string, Saved> {
  const incomingIds = new Set(incoming.map((n) => n.external_id));
  const savedIds = new Set(saved.map((s) => s.external_id));
  let orphans = saved.filter((s) => !incomingIds.has(s.external_id));
  let fresh = incoming.filter((n) => !savedIds.has(n.external_id));
  const moved = new Map<string, Saved>();
  if (orphans.length === 0 || fresh.length === 0) return moved;

  const renamed = renamedAccounts(orphans, saved, incoming);
  const sameAccount = (s: Saved, n: Incoming) => {
    const name = s.account_name ?? '';
    return (renamed.get(name) ?? name) === (n.account_name ?? '');
  };

  // Da comparação mais segura para a menos. Cada linha é usada uma vez só, então
  // duas compras iguais no mesmo dia continuam sendo duas.
  const rules: ((s: Saved, n: Incoming) => boolean)[] = [
    (s, n) => s.date === n.date && s.description === n.description,
    (s, n) => s.date === n.date && sameStore(s, n),
    (s, n) => s.date === n.date,
    // Uma conexão pode informar o dia da compra e a outra o dia do lançamento
    (s, n) => Math.abs(daysBetween(s.date, n.date)) <= 3 && sameStore(s, n),
    // Pendente que virou lançada: o texto e o dia mudam quando ela compensa.
    // Vale também ao contrário, se a conexão agora lida ainda a tem como pendente.
    (s, n) =>
      (s.status === 'PENDING' && clearedAfter(s.date, n.date)) ||
      (n.status === 'PENDING' && clearedAfter(n.date, s.date)),
  ];

  for (const rule of rules) {
    const pairs: { s: Saved; n: Incoming; gap: number }[] = [];
    for (const s of orphans) {
      for (const n of fresh) {
        if (sameMoney(s, n) && sameAccount(s, n) && rule(s, n)) {
          pairs.push({ s, n, gap: Math.abs(daysBetween(s.date, n.date)) });
        }
      }
    }
    const used = new Set<string>();
    for (const { s, n } of pairs.sort((a, b) => a.gap - b.gap)) {
      if (used.has(s.external_id) || moved.has(n.external_id)) continue;
      used.add(s.external_id);
      moved.set(n.external_id, s);
    }
    orphans = orphans.filter((s) => !used.has(s.external_id));
    fresh = fresh.filter((n) => !moved.has(n.external_id));
  }
  return moved;
}
