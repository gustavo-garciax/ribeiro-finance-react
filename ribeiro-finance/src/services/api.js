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

// Saldo: uma linha por usuário com o valor informado e o momento (set_at).
// O set_at é preenchido pelo banco a cada gravação.
export const balanceService = {
  get: async () => {
    const { data, error } = await supabase.from('balances').select('*').maybeSingle();
    if (error) throw error;
    return data; // null se a pessoa ainda não informou o saldo
  },

  set: async (amount) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Faça login para salvar o saldo.');
    const { data, error } = await supabase
      .from('balances')
      .upsert({ user_id: session.user.id, amount }, { onConflict: 'user_id' })
      .select()
      .single();
    if (error) throw error;
    return data;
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