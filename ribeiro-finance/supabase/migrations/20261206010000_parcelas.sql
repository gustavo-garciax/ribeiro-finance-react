-- =====================================================================
-- RibeiroFinance: parcelas (compras parceladas)
--
-- Cada linha é uma compra parcelada. As parcelas em si não são guardadas
-- uma a uma: o app calcula valor e vencimento de cada uma a partir do
-- total, da quantidade e do primeiro vencimento. paid_count diz quantas
-- já foram pagas (sempre as primeiras, em ordem).
--
-- Funciona no plano grátis (uma tabela e RLS).
-- Pode rodar mais de uma vez sem quebrar nada.
-- =====================================================================

begin;

create table if not exists public.installment_plans (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description  text not null check (char_length(description) between 1 and 100),
  total_amount numeric(14, 2) not null check (total_amount > 0),
  installments integer not null check (installments between 1 and 360),
  first_due    date not null,
  paid_count   integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint installment_plans_paid_range check (paid_count between 0 and installments)
);

create index if not exists installment_plans_user_id_idx
  on public.installment_plans (user_id);

-- RLS: cada pessoa só vê e mexe nas próprias parcelas
alter table public.installment_plans enable row level security;

drop policy if exists "installment_plans: ver as próprias"    on public.installment_plans;
drop policy if exists "installment_plans: criar as próprias"  on public.installment_plans;
drop policy if exists "installment_plans: editar as próprias" on public.installment_plans;
drop policy if exists "installment_plans: apagar as próprias" on public.installment_plans;

create policy "installment_plans: ver as próprias" on public.installment_plans
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "installment_plans: criar as próprias" on public.installment_plans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "installment_plans: editar as próprias" on public.installment_plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "installment_plans: apagar as próprias" on public.installment_plans
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Permissão só para usuários logados (visitantes continuam sem acesso)
grant select, insert, update, delete on public.installment_plans to authenticated;

commit;
