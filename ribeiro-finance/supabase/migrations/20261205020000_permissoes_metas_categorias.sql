-- =====================================================================
-- RibeiroFinance: permissões das tabelas de metas e categorias
--
-- Este projeto do Supabase não dá acesso automático a tabelas novas.
-- Aqui liberamos só para usuários LOGADOS (authenticated). Visitantes
-- sem login (anon) continuam sem acesso.
-- As regras de RLS continuam valendo: cada pessoa só vê os próprios dados.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

grant select, insert, update, delete on public.goals      to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
