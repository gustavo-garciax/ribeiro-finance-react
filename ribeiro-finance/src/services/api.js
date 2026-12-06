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