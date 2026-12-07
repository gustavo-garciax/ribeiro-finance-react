import { createClient } from '@supabase/supabase-js';

// A sessão fica guardada só na aba aberta (sessionStorage).
// Recarregar a página mantém o login; fechar a aba ou o navegador sai da conta,
// então toda vez que a pessoa abre o site ela passa pela tela de login.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      storage: window.sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

// Versões anteriores guardavam a sessão no localStorage (ficava logado para sempre).
// Apaga essa sessão antiga para ela não ficar esquecida no navegador.
Object.keys(window.localStorage)
  .filter((key) => key.startsWith('sb-') && key.includes('-auth-token'))
  .forEach((key) => window.localStorage.removeItem(key));
