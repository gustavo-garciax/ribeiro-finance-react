-- =====================================================================
-- RibeiroFinance: cada gasto pertence a um usuário + segurança por linha
--
-- Funciona no plano grátis do Supabase (só usa Auth, colunas e RLS).
-- Pode rodar mais de uma vez sem quebrar nada.
-- =====================================================================

begin;

-- 1) Coluna com o dono do gasto -----------------------------------------
alter table public.transactions
  add column if not exists user_id uuid references auth.users (id) on delete cascade;

-- O próprio banco preenche o dono com quem está logado,
-- então o app não precisa mandar o user_id ao salvar.
alter table public.transactions
  alter column user_id set default auth.uid();

-- 2) Gastos antigos (sem dono) vão para a primeira conta criada --------
update public.transactions
set user_id = (select id from auth.users order by created_at limit 1)
where user_id is null;

-- Só torna obrigatório se não sobrou nenhum gasto sem dono
-- (sobraria se ainda não existir nenhuma conta).
do $$
begin
  if not exists (select 1 from public.transactions where user_id is null) then
    alter table public.transactions alter column user_id set not null;
  end if;
end $$;

-- 3) Índice para buscar os gastos de um usuário rápido ------------------
create index if not exists transactions_user_id_idx
  on public.transactions (user_id);

-- 4) RLS: cada pessoa só vê e mexe nos próprios gastos ------------------
alter table public.transactions enable row level security;

-- Remove regras antigas (ex.: alguma que deixava a tabela aberta)
do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'transactions'
  loop
    execute format('drop policy %I on public.transactions', p.policyname);
  end loop;
end $$;

create policy "transactions: ver os próprios"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "transactions: criar os próprios"
  on public.transactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "transactions: editar os próprios"
  on public.transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "transactions: apagar os próprios"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

commit;
