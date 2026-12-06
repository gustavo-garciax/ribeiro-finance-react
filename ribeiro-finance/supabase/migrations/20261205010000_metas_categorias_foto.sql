-- =====================================================================
-- RibeiroFinance: metas, categorias e foto de perfil no Supabase
--
-- Funciona no plano grátis (tabelas, RLS, um trigger e 1 bucket do Storage).
-- Tudo roda numa transação: se algo falhar, nada é alterado.
--
-- ATENÇÃO: as tabelas goals e categories são recriadas do zero, porque o
-- app nunca gravou nada nelas. Se alguma delas tiver dados, o script PARA
-- com um aviso e não apaga nada.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0) Segurança: só recria as tabelas se estiverem vazias
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  -- a) Para se alguma tabela tiver dados
  if to_regclass('public.goals') is not null then
    if exists (select 1 from public.goals) then
      raise exception 'A tabela goals já tem dados. Nada foi alterado. Mande para o Claude o resultado de: select * from goals limit 5;';
    end if;
  end if;

  if to_regclass('public.categories') is not null then
    if exists (select 1 from public.categories) then
      raise exception 'A tabela categories já tem dados. Nada foi alterado. Mande para o Claude o resultado de: select * from categories limit 5;';
    end if;
  end if;

  -- b) Remove ligações (chaves estrangeiras) de outras tabelas para as antigas.
  --    Ex.: transactions.category_id -> categories. O app não usa essa coluna
  --    (guarda a categoria pelo nome), e como categories está vazia, ela está
  --    vazia em todos os gastos. A coluna fica; só a ligação sai.
  for r in
    select con.conrelid::regclass as tabela, con.conname
    from pg_constraint con
    where con.contype = 'f'
      and con.confrelid in (
        coalesce(to_regclass('public.goals')::oid, 0),
        coalesce(to_regclass('public.categories')::oid, 0)
      )
      and con.conrelid not in (
        coalesce(to_regclass('public.goals')::oid, 0),
        coalesce(to_regclass('public.categories')::oid, 0)
      )
  loop
    raise notice 'Removendo ligação % da tabela %', r.conname, r.tabela;
    execute format('alter table %s drop constraint %I', r.tabela, r.conname);
  end loop;

  -- c) Agora dá para recriar as tabelas
  drop table if exists public.goals;
  drop table if exists public.categories;
end $$;

-- ---------------------------------------------------------------------
-- 1) METAS
-- ---------------------------------------------------------------------
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 100),
  target_amount  numeric(12, 2) not null check (target_amount > 0),
  current_amount numeric(12, 2) not null default 0 check (current_amount >= 0),
  deadline       date,
  created_at     timestamptz not null default now()
);

create index goals_user_id_idx on public.goals (user_id);

alter table public.goals enable row level security;

create policy "goals: ver as próprias" on public.goals
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "goals: criar as próprias" on public.goals
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "goals: editar as próprias" on public.goals
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "goals: apagar as próprias" on public.goals
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- 2) CATEGORIAS (cada usuário tem as suas)
-- ---------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  color      text not null default '#94A3B8' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon       text not null default 'ellipsis',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index categories_user_id_idx on public.categories (user_id);

alter table public.categories enable row level security;

create policy "categories: ver as próprias" on public.categories
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "categories: criar as próprias" on public.categories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "categories: editar as próprias" on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "categories: apagar as próprias" on public.categories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Categorias padrão para toda conta nova (trigger no cadastro)
create or replace function public.handle_new_user_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, color, icon)
  values
    (new.id, 'Alimentação', '#F97316', 'utensils'),
    (new.id, 'Moradia',     '#3B82F6', 'home'),
    (new.id, 'Transporte',  '#8B5CF6', 'car'),
    (new.id, 'Saúde',       '#EC4899', 'heart-pulse'),
    (new.id, 'Lazer',       '#10B981', 'gamepad-2'),
    (new.id, 'Educação',    '#06B6D4', 'graduation-cap'),
    (new.id, 'Outros',      '#94A3B8', 'ellipsis')
  on conflict (user_id, name) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_categories on auth.users;
create trigger on_auth_user_created_categories
  after insert on auth.users
  for each row execute function public.handle_new_user_categories();

-- Categorias padrão para as contas que já existem
insert into public.categories (user_id, name, color, icon)
select u.id, d.name, d.color, d.icon
from auth.users u
cross join (values
  ('Alimentação', '#F97316', 'utensils'),
  ('Moradia',     '#3B82F6', 'home'),
  ('Transporte',  '#8B5CF6', 'car'),
  ('Saúde',       '#EC4899', 'heart-pulse'),
  ('Lazer',       '#10B981', 'gamepad-2'),
  ('Educação',    '#06B6D4', 'graduation-cap'),
  ('Outros',      '#94A3B8', 'ellipsis')
) as d (name, color, icon)
on conflict (user_id, name) do nothing;

-- ---------------------------------------------------------------------
-- 3) FOTO DE PERFIL (Storage)
--    Bucket público: a foto abre por link (como avatar em qualquer site),
--    mas só o dono consegue enviar, trocar ou apagar a própria foto.
--    Cada foto fica em avatars/<id-do-usuário>/avatar.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: ver a própria"     on storage.objects;
drop policy if exists "avatars: enviar a própria"  on storage.objects;
drop policy if exists "avatars: trocar a própria"  on storage.objects;
drop policy if exists "avatars: apagar a própria"  on storage.objects;

create policy "avatars: ver a própria" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: enviar a própria" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: trocar a própria" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: apagar a própria" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
