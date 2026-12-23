import { supabase } from './supabaseClient';

export const transactionService = {
  getAll: async () => {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .order('date', { ascending: false });
    if (error) throw error;
    return data;
  },

  create: async (transaction) => {
    const { data, error } = await supabase
      .from('transactions')
      .insert(transaction)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  update: async (id, updates) => {
    // .single() dá erro se nenhuma linha for alterada (ex.: RLS bloqueando o UPDATE)
    const { data, error } = await supabase
      .from('transactions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  delete: async (id) => {
    // .select() devolve as linhas apagadas: se vier vazio, o Supabase
    // não apagou nada (ex.: política de RLS bloqueando o DELETE).
    const { data, error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('Nenhum lançamento foi apagado (verifique as permissões de DELETE no Supabase).');
    }
    return id;
  },
};

// Banco (Pluggy): quem fala com a Pluggy é a Edge Function "pluggy-sync",
// no servidor. O navegador só manda o login (vai junto automaticamente);
// nenhuma chave da Pluggy passa por aqui.
export const bankSyncService = {
  sync: async () => {
    const { data, error } = await supabase.functions.invoke('pluggy-sync', { body: {} });
    if (error) {
      // Em erro HTTP, a resposta da função vem em error.context
      const status = error.context?.status;
      let message = 'Não foi possível atualizar agora. Tente de novo em alguns minutos.';
      if (status === 401) message = 'Sua sessão expirou. Saia e entre de novo.';
      else if (status === 403) message = 'Sua conta não tem permissão para buscar os dados do banco.';
      else {
        const body = await error.context?.json?.().catch(() => null);
        if (body?.error) message = body.error;
      }
      const err = new Error(message);
      err.status = status;
      throw err;
    }
    return data;
  },

  // Quando o app foi atualizado pela última vez (pelo botão ou sozinho).
  // Quem grava é a Edge Function; o app só lê.
  getStatus: async () => {
    const { data, error } = await supabase.from('bank_sync').select('*').maybeSingle();
    if (error) throw error;
    return data; // null enquanto não houve nenhuma atualização
  },
};

// Regras de categoria: "esta loja/pessoa (match_key) → esta categoria".
// Nascem quando você corrige a categoria de uma transação do Bradesco e são
// usadas pela Edge Function nas próximas atualizações.
export const categoryRuleService = {
  save: async (matchKey, category) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Faça login para salvar a regra.');
    const { error } = await supabase
      .from('category_rules')
      .upsert({ user_id: session.user.id, match_key: matchKey, category }, { onConflict: 'user_id,match_key' });
    if (error) throw error;
  },

  remove: async (matchKey) => {
    const { error } = await supabase.from('category_rules').delete().eq('match_key', matchKey);
    if (error) throw error;
  },

  // Aplica a regra nas outras transações do mesmo lugar que ainda estão em "Outros"
  applyToUncategorized: async (matchKey, category) => {
    const { data, error } = await supabase
      .from('transactions')
      .update({ category })
      .eq('source', 'pluggy')
      .eq('match_key', matchKey)
      .eq('type', 'expense')
      .or('category.is.null,category.eq.Outros')
      .select('id');
    if (error) throw error;
    return data?.length ?? 0;
  },
};

// Metas: colunas no banco em snake_case (target_amount, current_amount, deadline).
// O user_id é preenchido pelo próprio banco (default auth.uid()).
export const goalService = {
  getAll: async () => {
    const { data, error } = await supabase
      .from('goals')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data;
  },

  create: async (goal) => {
    const { data, error } = await supabase
      .from('goals')
      .insert(goal)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  update: async (id, updates) => {
    const { data, error } = await supabase
      .from('goals')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  delete: async (id) => {
    const { data, error } = await supabase.from('goals').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Nenhuma meta foi apagada.');
    return id;
  },
};

// Saldo: uma linha por usuário com o saldo do banco e quando foi lido.
// Quem grava é a Edge Function pluggy-sync; o app só lê.
export const balanceService = {
  get: async () => {
    const { data, error } = await supabase.from('balances').select('*').maybeSingle();
    if (error) throw error;
    return data; // null enquanto o banco não foi lido nenhuma vez
  },
};

// Parcelas: cada linha é uma compra parcelada (total, quantidade, 1º vencimento
// e quantas já foram pagas). Valor e data de cada parcela são calculados no app.
export const installmentService = {
  getAll: async () => {
    const { data, error } = await supabase
      .from('installment_plans')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  create: async (plan) => {
    const { data, error } = await supabase
      .from('installment_plans')
      .insert(plan)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  update: async (id, updates) => {
    const { data, error } = await supabase
      .from('installment_plans')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  delete: async (id) => {
    const { data, error } = await supabase.from('installment_plans').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Nenhum parcelamento foi apagado.');
    return id;
  },
};

// Categorias: cada usuário tem as suas (as padrão são criadas no cadastro).
export const categoryService = {
  getAll: async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data;
  },

  create: async (category) => {
    const { data, error } = await supabase
      .from('categories')
      .insert(category)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  delete: async (id) => {
    const { data, error } = await supabase.from('categories').delete().eq('id', id).select();
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Nenhuma categoria foi apagada.');
    return id;
  },
};