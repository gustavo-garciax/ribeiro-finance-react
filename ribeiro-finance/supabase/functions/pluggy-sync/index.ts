// =====================================================================
// RibeiroFinance: pluggy-sync
//
// Busca contas, saldos e transações do Bradesco (via Pluggy) e grava as
// transações no banco sem duplicar.
//
// Segurança:
//   - Nenhuma chave fica neste arquivo. Tudo vem dos secrets do Supabase:
//       PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITEM_IDS, ALLOWED_USER_ID
//       PLUGGY_MAIN_ITEM (opcional): a única conexão a usar. Aceita o código
//       de 8 letras/números que o painel Bradesco mostra, ou o ID inteiro.
//   - Antes de qualquer chamada à Pluggy, a função confere no Supabase quem
//     está logado. Se não for o ALLOWED_USER_ID, responde 403 e para.
//   - No botão Atualizar, a gravação usa o login da própria pessoa (não a chave
//     mestra), então as regras de RLS da tabela continuam valendo.
//   - Na atualização automática não há ninguém logado. Quem chama é o
//     agendamento do banco (migration 20261223120000), com um código sorteado
//     dentro do Vault do Supabase, que a função confere antes de tudo. Aí a
//     gravação usa a chave do servidor, sempre filtrando pelo ALLOWED_USER_ID.
//   - Publicar com verify_jwt desligado: o agendamento não tem login para
//     mostrar na entrada. Toda chamada é conferida aqui dentro, no passo 1.
//
// Documentação usada (Pluggy):
//   POST /auth, GET /items/{id}, PATCH /items/{id}, GET /accounts,
//   GET /v2/transactions (paginação por cursor; a /transactions antiga
//   foi descontinuada).
// =====================================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { matchMovedTransactions, type Saved } from './conciliar.ts';
import { itemProblem, toRefusal, type Refusal } from './recusa.ts';
import { hasNewCollection, latestCollection, syncRecord, type SyncOrigin } from './automatica.ts';

const PLUGGY_API = 'https://api.pluggy.ai';
// A partir de quando importar: nada antes desta data entra no app.
// Fixa de propósito: em janeiro, dezembro continua lá e janeiro soma em cima.
const IMPORT_FROM = '2026-12-01';
// A cada atualização relê no máximo os últimos 90 dias (para pegar
// pendentes que viraram lançados e transações que o banco manda atrasadas).
const DAYS_BACK = 90;
const REFRESH_AFTER_MIN = 15; // só pede dados novos ao banco se a última coleta for mais antiga que isso

// A proteção é o token de login (não há cookies), então liberar a origem é seguro.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------
// Pluggy
// ---------------------------------------------------------------------

async function pluggyAuth(clientId: string, clientSecret: string): Promise<string> {
  const res = await fetch(`${PLUGGY_API}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!res.ok) {
    // Não registra o corpo da requisição (tem o secret); só o status e o código de erro
    const err = await res.json().catch(() => ({}));
    throw new Error(`Pluggy /auth falhou: ${res.status} ${err?.code ?? ''}`.trim());
  }
  const { apiKey } = await res.json();
  return apiKey;
}

async function pluggyGet(apiKey: string, path: string) {
  const res = await fetch(`${PLUGGY_API}${path}`, { headers: { 'X-API-KEY': apiKey } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Pluggy GET ${path.split('?')[0]} falhou: ${res.status} ${err?.code ?? ''}`.trim());
  }
  return res.json();
}

// Pede ao banco uma nova coleta. É assíncrono: os dados chegam em alguns
// minutos. Limite da Pluggy: 20 por minuto, então só pedimos quando faz sentido.
// Devolve null se ela aceitou, ou o motivo da recusa. Uma recusa não para a
// atualização: o que a Pluggy já tem continua sendo lido.
async function pluggyRefreshItem(apiKey: string, itemId: string): Promise<Refusal | null> {
  let refusal: Refusal;
  try {
    const res = await fetch(`${PLUGGY_API}/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.ok) return null;
    refusal = toRefusal(res.status, await res.json().catch(() => null));
  } catch {
    refusal = toRefusal(0, null);
  }
  console.warn(`Coleta recusada na conexão ${shortId(itemId)}…: ${refusal.status} ${refusal.code ?? ''}`.trim());
  return refusal;
}

async function listAccounts(apiKey: string, itemId: string) {
  const all: any[] = [];
  let page = 1;
  while (true) {
    const data = await pluggyGet(apiKey, `/accounts?itemId=${itemId}&pageSize=500&page=${page}`);
    all.push(...(data.results ?? []));
    if (!data.totalPages || page >= data.totalPages) break;
    page += 1;
  }
  return all;
}

// /v2/transactions: segue o cursor "next" até acabar
async function listTransactions(apiKey: string, accountId: string, dateFrom: string) {
  const all: any[] = [];
  let path = `/v2/transactions?accountId=${accountId}&dateFrom=${dateFrom}`;
  for (let guard = 0; guard < 50; guard++) {
    const data = await pluggyGet(apiKey, path);
    all.push(...(data.results ?? []));
    const next: string | null = data.next ?? null;
    if (!next) break;
    if (next.startsWith('http')) path = next.replace(PLUGGY_API, '');
    else if (next.startsWith('?')) path = `/v2/transactions${next}`;
    else path = `/v2/transactions?accountId=${accountId}&after=${encodeURIComponent(next)}`;
  }
  return all;
}

// ---------------------------------------------------------------------
// Conversão para o formato do app
// ---------------------------------------------------------------------

// Pagamento de fatura do cartão: o gasto já entrou como compras no cartão,
// então importar o pagamento contaria o mesmo dinheiro duas vezes.
function isCardBillPayment(tx: any, accountType: string): boolean {
  const category = String(tx.category ?? '').toLowerCase();
  const desc = String(tx.description ?? '').toLowerCase();
  if (category.includes('credit card payment')) return true;
  if (/pag(to|amento)?\.?\s*(de\s*)?fatura/.test(desc)) return true;
  if (/pag(to|amento)?\.?\s*(de\s*)?cart(a|ã)o/.test(desc)) return true;
  // No cartão, o pagamento aparece como crédito "pagamento recebido"
  if (accountType === 'CREDIT' && tx.amount < 0 && /pagamento\s*recebido/.test(desc)) return true;
  return false;
}

// Banco: valor negativo = saiu dinheiro.
// Cartão: valor positivo = compra; negativo = estorno/crédito.
function toType(tx: any, accountType: string): 'income' | 'expense' {
  if (accountType === 'CREDIT') return tx.amount > 0 ? 'expense' : 'income';
  return tx.amount < 0 ? 'expense' : 'income';
}

// A Pluggy manda a data em UTC. Datas "cheias" (meia-noite UTC) já são o dia
// certo; as com horário são convertidas para o horário de Brasília.
function toLocalDate(iso: string): string {
  if (/T00:00:00(\.000)?Z$/.test(iso)) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
}

// 1º: pelo nome do estabelecimento na descrição do extrato (é o que o
// Bradesco manda: "COMPRA ELO DEBITO VISTA - SEARA ALIMENTOS", "PIX ... UBER").
const DESCRIPTION_RULES: [RegExp, string][] = [
  [/\buber\b|\b99\s?(app|pop|taxi)|autopass|bilhete unico|sptrans|\bmetro\b|cptm|emv cmt|top\s?pass|estacion|estapar|\bpvm\b|zona azul|posto|combust|ipiranga|shell|petrobras|sem parar|conectcar|veloe|pedagio/, 'Transporte'],
  [/ifood|rappi|aiqfome|restaurant|grill|churrasc|lanch|pizza|burger|mc ?donald|\bbk\b|habib|subway|padaria|panific|confeit|mercado|supermerc|atacad|assai|carrefour|pao de acucar|hortifruti|acougue|alimentos|conveniencia|cafeteria|\bcafe\b|sorvet|doceria/, 'Alimentação'],
  [/drogaria|farmacia|droga ?raia|drogasil|pague menos|hospital|clinica|laborat|odonto|dentista|smart ?fit|academia|bluefit|unimed|amil|hapvida/, 'Saúde'],
  [/ingresso|sympla|eventim|ticket|cinema|cinemark|netflix|spotify|disney|hbomax|\bhbo\b|prime video|globoplay|youtube|steam|playstation|xbox|nintendo|teatro|show\b|parque/, 'Lazer'],
  [/aluguel|condominio|\benel\b|sabesp|\blight\b|cemig|copel|comgas|naturgy|\bvivo\b|\bclaro\b|\btim\b|oi fibra|net servicos|internet|energia/, 'Moradia'],
  [/escola|colegio|faculdade|universidade|\bcurso|udemy|alura|coursera|livraria|papelaria/, 'Educação'],
];

// Categoria que a Pluggy calcula (em inglês; nomes da árvore de categorias
// dela: "Groceries", "Eating out", "Taxi and ride-hailing", "Pharmacy"...)
// → categorias padrão do app. Transferências ficam de fora (viram "Outros").
const CATEGORY_RULES: [RegExp, string][] = [
  [/^(transfer|same person|third-party|credit card payment|investment|fixed income|income|salary)/, 'Outros'],
  [/food|grocer|restaurant|eating|bakery|supermarket|delivery|drinks/, 'Alimentação'],
  [/transport|ride-hailing|taxi|gas station|fuel|parking|toll|vehicle|automotive|car rental|bicycle/, 'Transporte'],
  [/hous|\brent\b|utilit|electric|water|\bgas\b|internet|telecom|condo|urban land/, 'Moradia'],
  [/health|pharma|drugstore|dentist|optometry|hospital|clinic|\blabs?\b|gym|fitness|wellness/, 'Saúde'],
  [/leisure|entertain|ticket|cinema|theater|concert|travel|airline|hotel|streaming|gaming|sport/, 'Lazer'],
  [/educat|school|course|university|kindergarten|book/, 'Educação'],
];

// Ramo de atividade do estabelecimento (CNAE: código de 7 dígitos do
// cadastro da empresa). Vale pelo começo do código: "4711302" = supermercado.
const CNAE_RULES: [RegExp, string][] = [
  [/^(4711|4712|472[1-9]|561|562)/, 'Alimentação'],          // mercados, padarias, açougue, bebidas, restaurantes, lanchonetes
  [/^(4731|4732|491|492|5011|5021|5091|5099|511|5222|5223)/, 'Transporte'], // combustível, metrô/trem, ônibus, táxi, aéreo, estacionamento
  [/^(4771|86|9313)/, 'Saúde'],                               // farmácias, saúde, academias
  [/^(59|90|9311|9312|9319|932|5510|5590|7911|7912)/, 'Lazer'], // cinema, espetáculos, esporte/recreação, hotéis, viagens
  [/^(35|36|61|6810|6821|6822|8112)/, 'Moradia'],             // energia, gás, água, telefone/internet, imobiliária, condomínio
  [/^(85|4761)/, 'Educação'],                                 // ensino, livrarias e papelarias
];

// Sem acento e em minúsculas, para as regras pegarem "CONVENIÊNCIA" e "conveniencia"
function plain(text: unknown): string {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// "Chave" da loja ou pessoa: a descrição sem o que muda a cada compra
// (tipo da operação, datas, número do documento). É o que liga uma correção
// sua às próximas compras no mesmo lugar.
//   "PIX ENVIADO - DES  JORGE LUIS BARRETO 38 06/12 - DOCTO: 1513572" → "jorge luis barreto"
//   "COMPRA ELO DEBITO VISTA - SEARA ALIMENTOS LTDA - DOCTO: 86"       → "seara alimentos ltda"
//   "COMPRA ELO DEBITO VISTA - DOCTO: 61776" (pendente, sem nome)      → null (não vira regra)
const OPERATION_PREFIXES = [
  /compra (elo|visa|master(card)?)? ?debito (a )?vista/g,
  /compra debito app (elo|visa|master(card)?)?/g,
  /compra (elo|visa|master(card)?|cartao)/g,
  /pix qr code (dinamico|estatico)/g,
  /pix (enviado|recebido|agendado)/g,
  /transf(erencia)?\.? ?(autoriz\.?|saldo|entre c\/c|c\/sal p\/cc)*/g,
  /pagto\.?|pagamento/g,
  /\b(des|rem|docto)\b:?/g,
];

function matchKey(description: unknown): string | null {
  let s = plain(description);
  s = s.replace(/docto:?\s*\d+/g, ' ');
  s = s.replace(/\b\d{2}\/\d{2}(\/\d{2,4})?\b/g, ' '); // datas
  for (const re of OPERATION_PREFIXES) s = s.replace(re, ' ');
  s = s.replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim(); // números, símbolos, espaços
  return s.length >= 3 ? s.slice(0, 120) : null;
}

function firstMatch(text: string, rules: [RegExp, string][]): string | null {
  if (!text) return null;
  for (const [re, name] of rules) if (re.test(text)) return name;
  return null;
}

// Ordem das pistas, da mais confiável para a menos:
//   0. as suas correções (tabela category_rules: "esta loja/pessoa → esta categoria")
//   1. palavras na descrição do extrato ("SUPERMERCADO", "UBER")
//   2. nome do estabelecimento que a Pluggy identificou (merchant.name / razão social)
//   3. ramo de atividade do estabelecimento (merchant.cnae)
//   4. categoria do estabelecimento e categoria da transação calculadas pela Pluggy
// Os dados do estabelecimento (merchant) só vêm quando a Pluggy reconhece a
// loja e o recurso está ativo no plano; sem eles, as outras pistas continuam valendo.
function toCategory(tx: any, type: 'income' | 'expense', userRules: Map<string, string>): string {
  if (type === 'income') return 'Entradas'; // dinheiro que entrou não vai para a análise de gastos
  // 0. As suas correções ganham de tudo
  const key = matchKey(tx.description);
  if (key && userRules.has(key)) return userRules.get(key)!;
  const m = tx.merchant ?? {};
  const cnae = String(m.cnae ?? '').replace(/\D/g, '');
  return (
    firstMatch(plain(tx.description), DESCRIPTION_RULES) ??
    firstMatch(plain(`${m.name ?? ''} ${m.businessName ?? ''}`.trim()), DESCRIPTION_RULES) ??
    firstMatch(cnae, CNAE_RULES) ??
    firstMatch(plain(m.category), CATEGORY_RULES) ??
    firstMatch(plain(tx.category), CATEGORY_RULES) ??
    'Outros'
  );
}

// Só os 4 últimos dígitos do número da conta/cartão
function maskNumber(n: string | null): string | null {
  if (!n) return null;
  const digits = String(n).replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : null;
}

// Código curto da conexão: dá para reconhecer sem mostrar o ID inteiro
function shortId(itemId: string): string {
  return itemId.slice(0, 8);
}

function minutesSince(iso: string | null): number {
  if (!iso) return Infinity;
  return (Date.now() - new Date(iso).getTime()) / 60000;
}

// ---------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const env = {
    supabaseUrl: Deno.env.get('SUPABASE_URL'),
    anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
    serverKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    allowedUserId: Deno.env.get('ALLOWED_USER_ID'),
    clientId: Deno.env.get('PLUGGY_CLIENT_ID'),
    clientSecret: Deno.env.get('PLUGGY_CLIENT_SECRET'),
    itemIds: (Deno.env.get('PLUGGY_ITEM_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  };

  // Falta configuração: falha fechada (nunca libera por engano)
  if (!env.supabaseUrl || !env.anonKey || !env.serverKey || !env.allowedUserId || !env.clientId || !env.clientSecret || env.itemIds.length === 0) {
    console.error('Configuração incompleta: confira os secrets da função.');
    return json({ error: 'Função sem configuração.' }, 500);
  }

  // Conexão escolhida: as outras nem são consultadas. Se o código não bater
  // com exatamente uma da lista, para aqui em vez de adivinhar.
  const mainItem = (Deno.env.get('PLUGGY_MAIN_ITEM') ?? '').trim().toLowerCase();
  let itemIds = env.itemIds;
  if (mainItem) {
    itemIds = mainItem.length < 8 ? [] : env.itemIds.filter((id) => id.toLowerCase().startsWith(mainItem));
    if (itemIds.length !== 1) {
      console.error('PLUGGY_MAIN_ITEM não corresponde a uma única conexão de PLUGGY_ITEM_IDS.');
      return json({ error: 'A conexão escolhida não foi encontrada na configuração.' }, 500);
    }
  }

  // 1) Quem está chamando? -------------------------------------------
  // Cliente do servidor: não passa pelo RLS. No botão Atualizar, só anota o
  // horário em bank_sync (que o app lê, mas não altera).
  const server = createClient(env.supabaseUrl, env.serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const cronToken = req.headers.get('x-cron-token');
  const origin: SyncOrigin = cronToken === null ? 'manual' : 'auto';
  const userId = env.allowedUserId;
  let supabase = server;

  if (cronToken !== null) {
    const { data: valid, error } = await server.rpc('bank_sync_token_ok', { token: cronToken });
    if (error) console.error('Não foi possível conferir o código do agendamento:', error.message);
    if (error || valid !== true) return json({ error: 'Acesso negado.' }, 401);
  } else {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Faça login.' }, 401);

    // Cliente com o login da pessoa: tudo o que ele grava passa pelo RLS
    supabase = createClient(env.supabaseUrl, env.anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // getUser valida o token no servidor do Supabase (não confia só no conteúdo do token)
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) return json({ error: 'Login inválido ou expirado.' }, 401);

    if (userData.user.id !== userId) {
      console.warn('Acesso negado para outro usuário.');
      return json({ error: 'Acesso negado.' }, 403);
    }
  }

  // Anota no banco como foi esta atualização. Se a anotação falhar, os dados já
  // gravados continuam valendo; o app só mostra o horário anterior.
  const recordSync = async (ok: boolean, collectedAt: string | null = null) => {
    const { error } = await server
      .from('bank_sync')
      .upsert(syncRecord(userId, origin, ok, collectedAt, new Date().toISOString()), { onConflict: 'user_id' });
    if (error) console.error('Não foi possível anotar o horário da atualização:', error.message);
  };

  // 2) Pluggy --------------------------------------------------------
  try {
    const apiKey = await pluggyAuth(env.clientId, env.clientSecret);

    // Na automática, só segue se a Pluggy tiver uma coleta que o app ainda não leu
    if (origin === 'auto') {
      const { data: last, error } = await supabase
        .from('bank_sync')
        .select('bank_collected_at, last_failure_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      const current = await Promise.all(itemIds.map((id) => pluggyGet(apiKey, `/items/${id}`)));
      if (!hasNewCollection(current, last?.bank_collected_at)) {
        // A leitura funcionou e não falta nada: um aviso de falha antigo não vale mais
        if (last?.last_failure_at) {
          const { error: clearError } = await supabase
            .from('bank_sync')
            .update({ last_failure_at: null, last_failure_by: null })
            .eq('user_id', userId);
          if (clearError) throw clearError;
        }
        return json({ updated: false });
      }
    }

    // As suas regras de categoria. Se a leitura falhar,
    // segue sem elas em vez de parar a atualização.
    const userRules = new Map<string, string>();
    const { data: rulesData, error: rulesError } = await supabase
      .from('category_rules')
      .select('match_key, category')
      .eq('user_id', userId);
    if (rulesError) console.error('Não foi possível ler as regras de categoria:', rulesError.message);
    rulesData?.forEach((r) => userRules.set(r.match_key, r.category));

    const lastDays = new Date(Date.now() - DAYS_BACK * 86400000).toISOString().slice(0, 10);
    const dateFrom = lastDays > IMPORT_FROM ? lastDays : IMPORT_FROM; // a mais recente das duas

    const items: any[] = [];
    const accounts: any[] = [];
    const rows: any[] = [];
    let skippedBillPayments = 0;
    let duplicateAccountsSkipped = 0;
    let readFailed = false; // alguma conexão não pôde ser lida: não conta como atualizado
    // Quantas transações vieram com dados do estabelecimento (para saber se o recurso está ativo)
    const merchantStats = { total: 0, withMerchant: 0, withCnae: 0, withCategory: 0 };

    // A mesma conta pode estar conectada mais de uma vez na Pluggy (duas
    // conexões do mesmo banco). Cada conexão dá IDs diferentes para as mesmas
    // transações, então ler as duas duplicaria tudo. Por isso cada conta
    // (tipo + número) é lida uma vez só: vale a primeira conexão da lista
    // PLUGGY_ITEM_IDS, ou só a de PLUGGY_MAIN_ITEM quando ela está definida.
    // Se a conexão lida mudar, o passo 3 troca os IDs das linhas já salvas.
    const seenAccounts = new Set<string>();
    let bankBalance: number | null = null; // soma das contas correntes/poupança (sem cartão)
    const accountKey = (acc: any) => {
      const digits = String(acc.number ?? '').replace(/\D/g, '');
      return `${acc.type}|${acc.subtype}|${digits || acc.name}`;
    };

    for (const itemId of itemIds) {
      try {
        const item = await pluggyGet(apiKey, `/items/${itemId}`);

        // Só no botão Atualizar: pede dados novos ao banco se a última coleta estiver velha e não houver uma em andamento
        let refreshRequested = false;
        let refreshError: Refusal | null = null;
        if (origin === 'manual' && item.status !== 'UPDATING' && minutesSince(item.lastUpdatedAt) > REFRESH_AFTER_MIN) {
          refreshError = await pluggyRefreshItem(apiKey, itemId);
          refreshRequested = refreshError === null;
        }

        const summary = {
          id: itemId,
          shortId: shortId(itemId),
          inUse: false, // vira true quando alguma conta é lida por esta conexão
          status: refreshRequested ? 'UPDATING' : item.status,
          executionStatus: item.executionStatus,
          lastUpdatedAt: item.lastUpdatedAt,
          nextAutoSyncAt: item.nextAutoSyncAt ?? null,
          refreshRequested,
          refreshError,
          error: itemProblem(item),
        };
        items.push(summary);

        const itemAccounts = await listAccounts(apiKey, itemId);
        for (const acc of itemAccounts) {
          const key = accountKey(acc);
          if (seenAccounts.has(key)) {
            duplicateAccountsSkipped += 1;
            continue;
          }
          seenAccounts.add(key);
          summary.inUse = true;
          if (acc.type === 'BANK' && typeof acc.balance === 'number') {
            bankBalance = (bankBalance ?? 0) + acc.balance;
          }

          accounts.push({
            id: acc.id,
            itemId,
            name: acc.marketingName || acc.name,
            type: acc.type, // BANK | CREDIT
            subtype: acc.subtype,
            number: maskNumber(acc.number),
            balance: acc.balance,
            currencyCode: acc.currencyCode,
            creditLimit: acc.creditData?.creditLimit ?? null,
            availableCreditLimit: acc.creditData?.availableCreditLimit ?? null,
          });

          const txs = await listTransactions(apiKey, acc.id, dateFrom);
          for (const tx of txs) {
            if (typeof tx.amount !== 'number' || tx.amount === 0) continue;
            // A Pluggy filtra em UTC; aqui confere no horário de Brasília
            // (evita entrar uma compra da noite de 30/11)
            if (toLocalDate(tx.date) < dateFrom) continue;
            if (isCardBillPayment(tx, acc.type)) {
              skippedBillPayments += 1;
              continue;
            }
            const type = toType(tx, acc.type);
            merchantStats.total += 1;
            if (tx.merchant) merchantStats.withMerchant += 1;
            if (tx.merchant?.cnae) merchantStats.withCnae += 1;
            if (tx.category) merchantStats.withCategory += 1;
            rows.push({
              user_id: userId,
              source: 'pluggy',
              external_id: tx.id,
              description: String(tx.description ?? 'Sem descrição').slice(0, 200),
              amount: Math.abs(tx.amount),
              type,
              date: toLocalDate(tx.date),
              status: tx.status === 'PENDING' ? 'PENDING' : 'POSTED',
              account_name: acc.marketingName || acc.name,
              match_key: matchKey(tx.description),
              category: toCategory(tx, type, userRules), // ver abaixo quando ela é gravada
            });
          }
        }
      } catch (err) {
        // Uma conexão com problema não derruba a outra
        readFailed = true;
        console.error(`Erro na conexão ${shortId(itemId)}…:`, (err as Error).message);
        const failed = items.find((i) => i.id === itemId);
        const problem = { status: 'ERROR', error: 'Não foi possível ler esta conexão.' };
        if (failed) Object.assign(failed, problem);
        else items.push({ id: itemId, shortId: shortId(itemId), inUse: false, ...problem });
      }
    }

    console.log(
      `Pistas de categoria: ${merchantStats.total} transações, ` +
      `${merchantStats.withMerchant} com estabelecimento, ${merchantStats.withCnae} com ramo (CNAE), ` +
      `${merchantStats.withCategory} com categoria da Pluggy.`,
    );

    // 3) Gravar sem duplicar -----------------------------------------
    // Descobre quais já existem e com qual categoria estão.
    // Se a mesma transação vier duas vezes na resposta, fica só uma
    const unique = [...new Map(rows.map((r) => [r.external_id, r])).values()];

    const existing = new Map<string, string | null>(); // external_id → categoria atual
    const ids = unique.map((r) => r.external_id);
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase
        .from('transactions')
        .select('external_id, category')
        .eq('user_id', userId)
        .eq('source', 'pluggy')
        .in('external_id', ids.slice(i, i + 200));
      if (error) throw error;
      data?.forEach((r) => existing.set(r.external_id, r.category));
    }

    // Vieram transações com ID desconhecido? Pode ser a mesma compra lida por
    // outra conexão. Nesse caso a linha salva recebe o ID novo e segue como
    // "já existia". Se parar no meio, a próxima atualização continua daqui.
    let relinked = 0;
    if (unique.some((r) => !existing.has(r.external_id))) {
      const saved: Saved[] = [];
      for (let from = 0; ; from += 1000) { // o Supabase devolve no máximo 1000 por vez
        const { data, error } = await supabase
          .from('transactions')
          .select('external_id, date, amount, type, description, account_name, match_key, status, category')
          .eq('user_id', userId)
          .eq('source', 'pluggy')
          .gte('date', dateFrom)
          .order('id')
          .range(from, from + 999);
        if (error) throw error;
        saved.push(...((data ?? []) as Saved[]));
        if (!data || data.length < 1000) break;
      }
      for (const [newId, row] of matchMovedTransactions(saved, unique)) {
        if (existing.has(newId)) continue;
        const { error } = await supabase
          .from('transactions')
          .update({ external_id: newId })
          .eq('user_id', userId)
          .eq('source', 'pluggy')
          .eq('external_id', row.external_id);
        if (error) throw error;
        existing.set(newId, row.category);
        relinked += 1;
      }
      if (relinked > 0) console.log(`${relinked} transações já salvas passaram para a conexão em uso.`);
    }

    const toInsert = unique.filter((r) => !existing.has(r.external_id));
    const known = unique.filter((r) => existing.has(r.external_id));

    // Nas que já existem, a categoria só muda se estiver em "Outros" (ou vazia)
    // e agora der para identificar. Se você escolheu outra, ela fica.
    const isUnset = (c: string | null | undefined) => !c || c === 'Outros';
    const recategorize = known.filter((r) => isUnset(existing.get(r.external_id)) && !isUnset(r.category));
    // As demais: atualiza só o que vem do banco, sem mandar a categoria.
    // (Ficam num envio separado: num mesmo envio, quem não manda a coluna teria ela apagada.)
    const keepCategory = known
      .filter((r) => !recategorize.includes(r))
      .map(({ category: _category, ...rest }) => rest);

    // upsert com a regra (user_id, external_id): mesmo se rodar duas vezes ao
    // mesmo tempo, a mesma transação nunca entra duplicada.
    for (let i = 0; i < toInsert.length; i += 500) {
      const { error } = await supabase
        .from('transactions')
        .upsert(toInsert.slice(i, i + 500), { onConflict: 'user_id,external_id', ignoreDuplicates: true });
      if (error) throw error;
    }
    for (const batch of [recategorize, keepCategory]) {
      for (let i = 0; i < batch.length; i += 500) {
        const { error } = await supabase
          .from('transactions')
          .upsert(batch.slice(i, i + 500), { onConflict: 'user_id,external_id' });
        if (error) throw error;
      }
    }

    // 4) Saldo: o do banco passa a ser o saldo do app (o horário vem do banco de dados)
    if (bankBalance !== null) {
      const { error } = await supabase
        .from('balances')
        .upsert({ user_id: userId, amount: Math.round(bankBalance * 100) / 100 }, { onConflict: 'user_id' });
      if (error) throw error;
    }

    // 5) Horário da atualização: só avança se tudo foi lido e gravado
    const ok = !readFailed && accounts.length > 0;
    await recordSync(ok, latestCollection(items.filter((i) => i.inUse)));

    // O agendamento não precisa dos dados: a resposta dele fica guardada no banco por horas
    if (origin === 'auto') return ok ? json({ updated: true }) : json({ updated: false }, 502);

    return json({
      syncedAt: new Date().toISOString(),
      items,
      accounts,
      transactions: {
        inserted: toInsert.length,
        updated: known.length,
        relinked,
        recategorized: recategorize.length,
        userRules: userRules.size,
        skippedBillPayments,
      },
      duplicateAccountsSkipped,
      bankBalance,
      merchantStats,
    });
  } catch (err) {
    console.error('Erro ao sincronizar:', (err as Error).message);
    await recordSync(false);
    return json({ error: 'Não foi possível atualizar agora. Tente de novo em alguns minutos.' }, 502);
  }
});
