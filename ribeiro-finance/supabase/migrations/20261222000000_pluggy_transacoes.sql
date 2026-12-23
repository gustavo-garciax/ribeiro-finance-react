-- =====================================================================
-- RibeiroFinance: transações importadas do banco (Pluggy)
--
-- O que muda:
--   - source:       de onde veio o lançamento ('manual' ou 'pluggy').
--                   Todos os lançamentos que já existem viram 'manual'.
--   - external_id:  ID da transação na Pluggy. Vazio nos manuais.
--   - status:       PENDING (ainda não compensou) ou POSTED (lançada).
--   - account_name: nome da conta/cartão de onde veio.
--
-- Não duplicar: a regra "unique (user_id, external_id)" impede gravar a
-- mesma transação da Pluggy duas vezes. Lançamentos manuais têm
-- external_id vazio (NULL) e o Postgres não compara NULLs entre si,
-- então eles nunca entram nessa regra.
--
-- Nada é apagado. Pode rodar mais de uma vez sem quebrar nada.
-- =====================================================================

begin;

alter table public.transactions
  add column if not exists source       text not null default 'manual',
  add column if not exists external_id  text,
  add column if not exists status       text,
  add column if not exists account_name text;

-- Valores permitidos
alter table public.transactions
  drop constraint if exists transactions_source_check,
  add constraint transactions_source_check
    check (source in ('manual', 'pluggy'));

alter table public.transactions
  drop constraint if exists transactions_status_check,
  add constraint transactions_status_check
    check (status is null or status in ('PENDING', 'POSTED'));

-- Lançamento da Pluggy precisa ter o ID dela; manual não pode ter
alter table public.transactions
  drop constraint if exists transactions_external_id_check,
  add constraint transactions_external_id_check
    check (
      (source = 'pluggy' and external_id is not null)
      or (source = 'manual' and external_id is null)
    );

-- A regra que impede duplicar
alter table public.transactions
  drop constraint if exists transactions_user_external_id_key,
  add constraint transactions_user_external_id_key
    unique (user_id, external_id);

commit;
