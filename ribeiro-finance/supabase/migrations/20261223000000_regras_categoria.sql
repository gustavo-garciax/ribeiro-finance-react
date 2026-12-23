-- =====================================================================
-- RibeiroFinance: regras de categoria (o app aprende com as suas correções)
--
-- O que muda:
--   - transactions.match_key: a "chave" da loja ou pessoa de cada transação
--     do banco (ex.: "jorge luis barreto"), preenchida pela Edge Function.
--   - category_rules: as suas regras "chave → categoria". Nascem quando você
--     corrige a categoria de uma transação do Bradesco no app.
--
-- Nada existente é alterado ou apagado. Pode rodar mais de uma vez.
-- =====================================================================

begin;

-- 1) Chave da loja/pessoa em cada transação ----------------------------
alter table public.transactions
  add column if not exists match_key text;

create index if not exists transactions_user_match_key_idx
  on public.transactions (user_id, match_key)
  where match_key is not null;

-- 2) Regras de categoria -----------------------------------------------
create table if not exists public.category_rules (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_key  text not null check (char_length(match_key) between 3 and 120),
  category   text not null check (char_length(category) between 1 and 40),
  updated_at timestamptz not null default now(),
  unique (user_id, match_key)
);

-- Horário da última mudança vem sempre do banco
create or replace function public.category_rules_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists category_rules_touch_updated_at on public.category_rules;
create trigger category_rules_touch_updated_at
  before insert or update on public.category_rules
  for each row execute function public.category_rules_touch_updated_at();

-- 3) RLS: cada pessoa só vê e mexe nas próprias regras -----------------
alter table public.category_rules enable row level security;

drop policy if exists "category_rules: ver as próprias"    on public.category_rules;
drop policy if exists "category_rules: criar as próprias"  on public.category_rules;
drop policy if exists "category_rules: editar as próprias" on public.category_rules;
drop policy if exists "category_rules: apagar as próprias" on public.category_rules;

create policy "category_rules: ver as próprias" on public.category_rules
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "category_rules: criar as próprias" on public.category_rules
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "category_rules: editar as próprias" on public.category_rules
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "category_rules: apagar as próprias" on public.category_rules
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Permissão só para usuários logados (visitantes continuam sem acesso)
grant select, insert, update, delete on public.category_rules to authenticated;

commit;
