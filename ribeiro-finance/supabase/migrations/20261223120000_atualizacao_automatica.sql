-- =====================================================================
-- RibeiroFinance: atualização automática do banco, uma vez por dia
--
-- O que muda:
--   - bank_sync: uma linha por usuário com o horário da última atualização que
--     deu certo, de quando são os dados do banco e a última falha. É o que o
--     painel Bradesco mostra. O app só lê; quem grava é a Edge Function.
--   - Um agendamento (pg_cron) que chama a Edge Function pluggy-sync.
--
-- Por que não há hora fixa: a Pluggy coleta 24 horas depois do FIM da coleta
-- anterior, então o horário muda de um dia para o outro e pode atrasar. A cada
-- 30 minutos o banco olha a última coleta lida: com menos de 23 horas, não faz
-- nada. Depois disso, chama a função até a coleta nova chegar.
--
-- Segurança: nenhuma chave aqui. O código que o agendamento mostra à função é
-- sorteado pelo próprio banco e fica cifrado no Vault.
--
-- Falta uma coisa que não vai no repositório: o endereço do projeto, também no
-- Vault. Rode uma vez, trocando pelo endereço certo:
--   select vault.create_secret('https://SEU-PROJETO.supabase.co', 'project_url');
--
-- Para desligar: select cron.unschedule('bank-sync');
--
-- Nada existente é alterado ou apagado. Pode rodar mais de uma vez.
-- =====================================================================

begin;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 1) Horário da última atualização --------------------------------------
create table if not exists public.bank_sync (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  app_updated_at    timestamptz, -- última vez que o app leu e gravou tudo
  updated_by        text check (updated_by in ('auto', 'manual')),
  bank_collected_at timestamptz, -- quando a Pluggy coletou esses dados no banco
  last_failure_at   timestamptz, -- vazio quando a última tentativa deu certo
  last_failure_by   text check (last_failure_by in ('auto', 'manual'))
);

-- RLS: cada pessoa só vê a própria linha, e ninguém altera pelo app
alter table public.bank_sync enable row level security;

drop policy if exists "bank_sync: ver o próprio" on public.bank_sync;
create policy "bank_sync: ver o próprio" on public.bank_sync
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.bank_sync from anon, authenticated;
grant select on public.bank_sync to authenticated;

-- O que a Edge Function usa quando não há ninguém logado
grant select, insert, update on public.bank_sync, public.transactions, public.balances to service_role;
grant select on public.category_rules to service_role;

-- 2) Código do agendamento ----------------------------------------------
-- Sorteado aqui dentro: não passa por arquivo, tela nem conversa
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'bank_sync_token') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'bank_sync_token',
      'Código que o agendamento bank-sync mostra à Edge Function pluggy-sync'
    );
  end if;
end;
$$;

-- A função pergunta se o código está certo; o código em si nunca sai do banco
create or replace function public.bank_sync_token_ok(token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from vault.decrypted_secrets
    where name = 'bank_sync_token'
      -- compara os resumos, para o tempo de resposta não dar pistas do código
      and sha256(convert_to(decrypted_secret, 'UTF8')) = sha256(convert_to(token, 'UTF8'))
  );
$$;

revoke all on function public.bank_sync_token_ok(text) from public, anon, authenticated;
grant execute on function public.bank_sync_token_ok(text) to service_role;

-- 3) Agendamento ----------------------------------------------------------
-- Fora do schema public: não fica acessível pela API
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.bank_sync_tick()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_url   text;
  v_token text;
begin
  -- A última coleta lida ainda é recente e nada falhou: não há o que buscar
  if exists (
    select 1 from public.bank_sync
    where bank_collected_at > now() - interval '23 hours'
      and last_failure_at is null
  ) then
    return null;
  end if;

  select decrypted_secret into v_url   from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'bank_sync_token';
  if v_url is null or v_token is null then
    raise exception 'Falta project_url ou bank_sync_token no Vault';
  end if;

  return net.http_post(
    url := v_url || '/functions/v1/pluggy-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-token', v_token),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function private.bank_sync_tick() from public;

-- Agendar com o mesmo nome substitui o anterior, sem duplicar
select cron.schedule('bank-sync', '7,37 * * * *', 'select private.bank_sync_tick()');

commit;
