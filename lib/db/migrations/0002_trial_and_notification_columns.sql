-- Columns the app reads/writes that were missing from the live database.
-- Additive only: safe to re-run.
alter table public.settings
  add column if not exists trial_session_limit integer not null default 3,
  add column if not exists trial_client_cap integer not null default 10,
  add column if not exists trial_clients_current integer not null default 0;

alter table public.notifications
  add column if not exists conversation_id integer references public.conversations(id),
  add column if not exists entity_type varchar(50) not null default 'chat',
  add column if not exists read_at timestamptz;
