// =====================================================================
// Por que a coleta não aconteceu, em português
//
// Só diz o que a resposta da Pluggy permite afirmar. Quando o código não é
// conhecido, a frase é neutra e o código vai junto, para dar para pesquisar.
// =====================================================================

export type Refusal = {
  status: number; // código HTTP (0 = nem chegou resposta)
  code: string | null; // código de erro da Pluggy, quando ela manda
  reason: string; // frase para mostrar no app
  detail: string | null; // o texto original da Pluggy, em inglês
  autoOnly: boolean; // true = não é defeito: esta conexão só recebe dados na coleta automática
};

// Texto que vem de fora: curto, numa linha só e sem IDs de conexão
function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.slice(0, 200) : null;
}

function reasonFor(status: number): string {
  if (status === 0) return 'Não houve resposta da Pluggy ao pedir dados novos.';
  if (status === 401 || status === 403) return 'A Pluggy não autorizou o pedido de dados novos para esta conexão.';
  if (status === 404) return 'A Pluggy não encontrou esta conexão. Ela pode ter sido removida.';
  if (status === 409) return 'A Pluggy disse que o pedido não combina com a situação atual desta conexão.';
  if (status === 429) return 'A Pluggy recebeu pedidos demais. Espere um pouco e tente de novo.';
  if (status >= 500) return 'A Pluggy está com problema agora. Tente de novo mais tarde.';
  return 'A Pluggy recusou o pedido de dados novos para esta conexão.';
}

// As conexões do MeuPluggy não aceitam pedido de coleta. A Pluggy responde 400
// com o código "400", que não diz nada; só o texto identifica o caso. Se ele
// mudar, a recusa volta a aparecer como as outras, com o motivo.
const AUTO_ONLY = /meupluggy item can.?t be updated/i;

export function toRefusal(status: number, body: any): Refusal {
  const rawCode = body?.code ?? null;
  const detail = cleanText(body?.message);
  const autoOnly = status === 400 && AUTO_ONLY.test(detail ?? '');
  return {
    status,
    code: rawCode === null ? null : cleanText(String(rawCode)),
    reason: autoOnly ? 'A Pluggy só atualiza esta conexão na coleta automática.' : reasonFor(status),
    detail,
    autoOnly,
  };
}

// Situação da própria conexão (campos status e error.code da Pluggy).
// Nomes dos códigos: tipos públicos do pacote oficial pluggy-sdk.
const ERROR_REASONS: Record<string, string> = {
  INVALID_CREDENTIALS: 'O banco não aceitou os dados de acesso. É preciso reconectar na Pluggy.',
  INVALID_CREDENTIALS_MFA: 'O banco não aceitou o código de confirmação. É preciso reconectar na Pluggy.',
  ALREADY_LOGGED_IN: 'O banco avisou que já havia outra sessão aberta nessa conta.',
  SITE_NOT_AVAILABLE: 'O banco estava fora do ar na última coleta.',
  ACCOUNT_LOCKED: 'O banco informou que o acesso está bloqueado. Veja no app do Bradesco.',
  ACCOUNT_CREDENTIALS_RESET: 'O banco pediu para refazer os dados de acesso.',
  CONNECTION_ERROR: 'A Pluggy não conseguiu se conectar ao banco na última coleta.',
  ACCOUNT_NEEDS_ACTION: 'O banco pede uma ação sua no app do Bradesco antes de liberar os dados.',
  USER_AUTHORIZATION_PENDING: 'Falta você autorizar o compartilhamento no banco.',
  USER_AUTHORIZATION_NOT_GRANTED: 'A autorização de compartilhamento não foi concedida no banco.',
  USER_NOT_SUPPORTED: 'A Pluggy informou que não atende este tipo de conta.',
  USER_INPUT_TIMEOUT: 'O tempo para confirmar o acesso acabou. É preciso reconectar na Pluggy.',
  UNEXPECTED_ERROR: 'A última coleta falhou por um erro inesperado.',
};

const STATUS_REASONS: Record<string, string> = {
  LOGIN_ERROR: 'A conexão perdeu o acesso ao banco. É preciso reconectar na Pluggy.',
  OUTDATED: 'A última coleta desta conexão falhou.',
  WAITING_USER_INPUT: 'A conexão espera um dado seu na Pluggy para continuar.',
  WAITING_USER_ACTION: 'A conexão espera uma confirmação sua para continuar.',
};

// null = a conexão não informa nenhum problema
export function itemProblem(item: any): string | null {
  const code = item?.error?.code;
  if (code && Object.hasOwn(ERROR_REASONS, code)) return ERROR_REASONS[code];
  if (Object.hasOwn(STATUS_REASONS, item?.status ?? '')) return STATUS_REASONS[item.status];
  if (item?.error) return `A conexão informou um erro${code ? ` (${cleanText(String(code))})` : ''}.`;
  return null;
}
