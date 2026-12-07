-- =====================================================================
-- RibeiroFinance: saldo (quanto dinheiro a pessoa tem)
--
-- Como funciona:
--   - A pessoa informa quanto tem. Guardamos o valor e o momento (set_at).
--   - Todo gasto lançado DEPOIS desse momento é descontado do saldo no app.
--   - Gastos lançados antes não mexem no saldo (já estavam no valor informado).
--
-- Funciona no plano grátis (uma tabela, RLS e um trigger).
-- Pode rodar mais de uma vez sem quebrar nada.
-- =====================================================================

begin;

-- 1) Momento em que cada gasto foi lançado ------------------------------
--    (tabelas criadas pelo painel do Supabase normalmente já têm essa coluna;
--    se não tiver, os gastos antigos recebem a data de agora, o que é o certo:
--    eles ficam "antes" do primeiro saldo informado)
alter table public.transactions
  add column if not exists created_at timestamptz not null default now();

-- 2) Tabela do saldo: uma linha por usuário -----------------------------
create table if not exists public.balances (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  amount  numeric(14, 2) not null default 0,
  set_at  timestamptz not null default now()
);

-- O horário vem sempre do banco (o mesmo relógio do created_at dos gastos),
-- nunca do computador da pessoa.
create or replace function public.balances_touch_set_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.set_at := now();
  return new;
end;
$$;

drop trigger if exists balances_touch_set_at on public.balances;
create trigger balances_touch_set_at
  before insert or update on public.balances
  for each row execute function public.balances_touch_set_at();

-- 3) RLS: cada pessoa só vê e mexe no próprio saldo --------------------
alter table public.balances enable row level security;

drop policy if exists "balances: ver o próprio"    on public.balances;
drop policy if exists "balances: criar o próprio"  on public.balances;
drop policy if exists "balances: editar o próprio" on public.balances;

create policy "balances: ver o próprio" on public.balances
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "balances: criar o próprio" on public.balances
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "balances: editar o próprio" on public.balances
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4) Permissão para usuários logados (visitantes continuam sem acesso)
grant select, insert, update on public.balances to authenticated;

commit;
