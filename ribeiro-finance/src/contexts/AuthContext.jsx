import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { AuthContext } from './authContextInstance';

/**
 * Guarda quem está logado (via Supabase Auth) e oferece
 * as funções de entrar, criar conta e sair.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // O primeiro evento (INITIAL_SESSION) traz a sessão da aba, se houver.
    // Ela só existe enquanto a aba está aberta (ver supabaseClient.js):
    // recarregar mantém o login, abrir o site de novo pede login.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async ({ name, email, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name }, // fica em user.user_metadata.name
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw error;

    // Com confirmação de e-mail ligada, o Supabase não dá erro para e-mail
    // já cadastrado: devolve um usuário sem "identities".
    if (data.user && data.user.identities?.length === 0) {
      const err = new Error('User already registered');
      err.code = 'user_already_exists';
      throw err;
    }

    // Sem sessão = precisa confirmar o e-mail antes de entrar
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signIn,
      signUp,
      signOut,
    }),
    [session, loading, signIn, signUp, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
