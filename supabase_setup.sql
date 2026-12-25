-- ============================================================================
-- Gemini Nexus (inquire) — full database setup for a FRESH Supabase project.
-- Run this in the Supabase Dashboard -> SQL Editor (one shot). Idempotent: safe
-- to re-run. It recreates everything the app expects that is NOT in the repo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tables (mirror of lib/db/schema.ts)
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id serial primary key,
  auth_id varchar(255) not null unique,
  email varchar(255) not null unique,
  name varchar(255) not null,
  avatar text,
  role varchar(50),
  status varchar(20) not null default 'active',
  field varchar(30),
  referral_code varchar(20) unique,
  parent_agent_id integer references public.users(id) on delete set null,
  profile jsonb,
  onboarded_at timestamp,
  signup_notified boolean not null default false,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.settings (
  id integer primary key default 1,
  whatsapp_number varchar(20) default '233206478727',
  telegram_username varchar(50) default 'GeminiNexusAdmin',
  instagram_username varchar(50) default 'GeminiNexusAdmin',
  snapchat_username varchar(50) default 'GeminiNexus',
  contact_email varchar(120),
  telegram_bot_token text default '',
  telegram_chat_id varchar(50) default '',
  file_retention_days integer not null default 7,
  chat_greeting text,
  chat_away_message text,
  visit_alert_at timestamptz,
  auto_reply_enabled boolean not null default true,
  commission_percent numeric(5,2) default '10',
  vapid_public_key text,
  vapid_private_key text,
  logo_url text,
  favicon_url text,
  updated_at timestamp default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.conversations (
  id serial primary key,
  client_name varchar(255) not null,
  client_email varchar(255),
  status varchar(20) default 'active',
  assigned_to integer references public.users(id),
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.messages (
  id serial primary key,
  conversation_id integer references public.conversations(id),
  sender_type varchar(20) not null,
  sender_id integer references public.users(id),
  content text not null,
  read boolean default false,
  -- WhatsApp-style extras (schema drift — added live, not in schema.ts):
  reply_to integer,
  edited_at timestamptz,
  deleted_at timestamptz,
  reactions jsonb,
  created_at timestamp not null default now()
);

create table if not exists public.uploads (
  id serial primary key,
  conversation_id integer references public.conversations(id),
  file_name varchar(255) not null,
  file_url text not null,
  file_type varchar(100),
  file_size integer,
  uploaded_by varchar(20) not null,
  user_id integer references public.users(id),
  created_at timestamp not null default now()
);

create table if not exists public.submissions (
  id serial primary key,
  ticket_id varchar(20) not null unique,
  category varchar(50) not null,
  service_type varchar(100) not null,
  title varchar(120),
  scope varchar(50),
  urgency varchar(50),
  client_contact varchar(50),
  brief_details text,
  file_urls text,
  status varchar(30) default 'Pending Quote',
  assigned_to integer references public.users(id),
  referred_by integer references public.users(id),
  price_ghs numeric(10,2),
  commission_ghs numeric(10,2),
  referral_commission_ghs numeric(10,2),
  upline_agent_id integer references public.users(id) on delete set null,
  revision_count integer not null default 0,
  client_signoff_at timestamp,
  commission_status varchar(20) not null default 'PENDING',
  override_ghs numeric(10,2),
  assigned_at timestamp,
  paid_at timestamp,
  handoff_note text,
  handoff_at timestamp,
  qa_checklist jsonb,
  qa_signed_off_at timestamp,
  specialist_fee_ghs numeric(10,2),
  quote_net_margin_ghs numeric(10,2),
  payout_reference varchar(120),
  settlement_date timestamp,
  created_at timestamp default now()
);

create table if not exists public.announcements (
  id serial primary key,
  title varchar(120) not null,
  body text not null,
  field varchar(30),
  created_by integer references public.users(id),
  created_at timestamp not null default now()
);

create table if not exists public.push_subscriptions (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamp not null default now()
);

create table if not exists public.staff_accounts (
  id serial primary key,
  full_name varchar(120) not null,
  email varchar(160) not null unique,
  role varchar(60) not null,
  password_hash varchar(255) not null,
  must_change_password boolean not null default true,
  active boolean not null default true,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists public.chatbot_replies (
  id serial primary key,
  question varchar(120) not null,
  keywords text not null,
  reply text not null,
  sort integer not null default 0,
  enabled boolean not null default true,
  created_at timestamp not null default now()
);

create table if not exists public.chatbot_misses (
  id serial primary key,
  question varchar(300) not null unique,
  hits integer not null default 1,
  last_at timestamp not null default now()
);

create table if not exists public.notifications (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  title varchar(160) not null,
  body text,
  url varchar(300),
  tag varchar(80),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.complaints (
  id serial primary key,
  user_id integer references public.users(id) on delete set null,
  category varchar(40) not null default 'Other',
  subject varchar(150) not null,
  body text not null,
  anonymous boolean not null default false,
  status varchar(20) not null default 'Open',
  response text,
  responded_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 1b. Refined sub-agent network + margin-safe override ledger (idempotent).
--     Existing projects get the new columns; fresh projects already have them
--     from the create statements above. Constraints are added only once.
-- ---------------------------------------------------------------------------
alter table public.users add column if not exists parent_agent_id integer;
alter table public.submissions add column if not exists upline_agent_id integer;
alter table public.submissions add column if not exists revision_count integer not null default 0;
alter table public.submissions add column if not exists client_signoff_at timestamp;
alter table public.submissions add column if not exists commission_status varchar(20) not null default 'PENDING';
alter table public.submissions add column if not exists override_ghs numeric(10,2);

-- Specialist handoff, pre-delivery quality assurance and quote guardrail fields.
-- payout_reference / settlement_date are written by the admin payout-batch API
-- (owned separately); no constraints are added so existing rows stay valid.
alter table public.submissions add column if not exists handoff_note text;
alter table public.submissions add column if not exists handoff_at timestamp;
alter table public.submissions add column if not exists qa_checklist jsonb;
alter table public.submissions add column if not exists qa_signed_off_at timestamp;
alter table public.submissions add column if not exists specialist_fee_ghs numeric(10,2);
alter table public.submissions add column if not exists quote_net_margin_ghs numeric(10,2);
alter table public.submissions add column if not exists payout_reference varchar(120);
alter table public.submissions add column if not exists settlement_date timestamp;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_parent_agent_id_fkey' and conrelid = 'public.users'::regclass) then
    alter table public.users add constraint users_parent_agent_id_fkey
      foreign key (parent_agent_id) references public.users(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'submissions_upline_agent_id_fkey' and conrelid = 'public.submissions'::regclass) then
    alter table public.submissions add constraint submissions_upline_agent_id_fkey
      foreign key (upline_agent_id) references public.users(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'submissions_revision_count_range' and conrelid = 'public.submissions'::regclass) then
    alter table public.submissions add constraint submissions_revision_count_range
      check (revision_count >= 0 and revision_count <= 2);
  end if;
end $$;

create index if not exists users_parent_agent_id_idx on public.users (parent_agent_id);
create index if not exists submissions_referred_by_idx on public.submissions (referred_by);
create index if not exists submissions_assigned_to_idx on public.submissions (assigned_to);
create index if not exists submissions_upline_agent_id_idx on public.submissions (upline_agent_id);
create index if not exists submissions_commission_status_idx on public.submissions (commission_status);

create table if not exists public.testimonials (
  id serial primary key,
  name varchar(120) not null,
  role varchar(120),
  rating integer not null default 5,
  body text not null,
  status varchar(20) not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.flagged_contacts (
  id serial primary key,
  phone varchar(80) not null,
  phone_key varchar(80) not null unique,
  reason varchar(120) not null default 'High risk',
  note text,
  created_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Ticket-number generator: AC-2610-001 (academic), MD-… (media), IT-… (systems)
--    Sequence is per (prefix, YYMM). Not stored in the repo — reconstructed here.
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_counters (
  prefix text not null,
  period text not null,
  n integer not null default 0,
  primary key (prefix, period)
);

create or replace function public.next_ticket_id(cat text)
returns text language plpgsql as $$
declare pfx text; per text; seq integer;
begin
  pfx := case lower(cat)
            when 'academic' then 'AC'
            when 'media'    then 'MD'
            when 'systems'  then 'IT'
            else 'GN' end;
  per := to_char(now(), 'YYMM');
  insert into public.ticket_counters (prefix, period, n) values (pfx, per, 1)
    on conflict (prefix, period) do update set n = public.ticket_counters.n + 1
    returning n into seq;
  return pfx || '-' || per || '-' || lpad(seq::text, 3, '0');
end $$;

-- ---------------------------------------------------------------------------
-- 3. Realtime: live chat + dashboards subscribe to changes on these tables
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='uploads') then
    alter publication supabase_realtime add table public.uploads;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Storage buckets + policies
--    'uploads'     : brief & chat file attachments (clients upload via anon key).
--    'site-assets' : logo/favicon (super-admin AssetManager).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', true)
  on conflict (id) do update set public = true;
insert into storage.buckets (id, name, public) values ('site-assets', 'site-assets', true)
  on conflict (id) do update set public = true;

-- uploads: public read; anon + authenticated may upload / change / remove their files
drop policy if exists "uploads public read"   on storage.objects;
drop policy if exists "uploads write insert"   on storage.objects;
drop policy if exists "uploads write update"   on storage.objects;
drop policy if exists "uploads write delete"   on storage.objects;
create policy "uploads public read" on storage.objects
  for select using (bucket_id = 'uploads');
create policy "uploads write insert" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'uploads');
create policy "uploads write update" on storage.objects
  for update to anon, authenticated using (bucket_id = 'uploads');
create policy "uploads write delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'uploads');

drop policy if exists "site-assets public read" on storage.objects;
drop policy if exists "site-assets auth insert"  on storage.objects;
drop policy if exists "site-assets auth update"  on storage.objects;
drop policy if exists "site-assets auth delete"  on storage.objects;
create policy "site-assets public read" on storage.objects
  for select using (bucket_id = 'site-assets');
create policy "site-assets auth insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'site-assets');
create policy "site-assets auth update" on storage.objects
  for update to authenticated using (bucket_id = 'site-assets');
create policy "site-assets auth delete" on storage.objects
  for delete to authenticated using (bucket_id = 'site-assets');

-- ---------------------------------------------------------------------------
-- 5. Role privileges — the browser (anon key) inserts/selects messages,
--    conversations and uploads directly via supabase-js, so grant access.
--    (Server routes use DATABASE_URL as postgres and bypass this.)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- Disable RLS on the app tables. The browser uses the anon key to read/write chat
-- messages, conversations and uploads directly; server routes use DATABASE_URL
-- (postgres) and bypass RLS. If a prior tool enabled RLS, this turns it back off.
do $$
declare t text;
begin
  foreach t in array array[
    'users','settings','conversations','messages','uploads','submissions',
    'announcements','push_subscriptions','staff_accounts','chatbot_replies',
    'chatbot_misses','notifications','complaints','testimonials','flagged_contacts','ticket_counters'
  ] loop
    execute format('alter table if exists public.%I disable row level security', t);
  end loop;
end $$;

-- Make sure the single settings row exists (branding, VAPID keys, commission percentage, and more)
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ============================================================================
-- Done. The first user to sign in with the Google account matching
-- SUPER_ADMIN_EMAIL is promoted to super_admin automatically by the app.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 12. Admin operations: audit log, rate limits, ticket timeline, payments,
--     saved filters, quote/deadline columns. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
alter table public.settings add column if not exists pricing_config jsonb;
alter table public.settings add column if not exists notification_config jsonb;
alter table public.submissions add column if not exists due_at timestamp;
alter table public.submissions add column if not exists quote_lane varchar(100);
alter table public.submissions add column if not exists quote_hours numeric(6,2);
alter table public.submissions add column if not exists quote_pages numeric(6,2);
alter table public.submissions add column if not exists quote_deadline varchar(80);
alter table public.submissions add column if not exists quote_breakdown jsonb;
alter table public.submissions add column if not exists quote_sent_at timestamp;
alter table public.submissions add column if not exists payment_method varchar(40);
alter table public.uploads add column if not exists submission_id integer references public.submissions(id) on delete cascade;

create table if not exists public.audit_logs (
  id serial primary key,
  actor_id integer references public.users(id) on delete set null,
  actor_email varchar(255),
  actor_role varchar(50),
  action varchar(80) not null,
  entity varchar(60),
  entity_id varchar(80),
  detail jsonb,
  ip varchar(80),
  user_agent varchar(300),
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs(actor_id);

create table if not exists public.auth_rate_limits (
  key varchar(200) primary key,
  attempts integer not null default 0,
  window_start timestamptz not null default now(),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.ticket_notes (
  id serial primary key,
  submission_id integer not null references public.submissions(id) on delete cascade,
  author_id integer references public.users(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists ticket_notes_submission_idx on public.ticket_notes(submission_id);

create table if not exists public.ticket_events (
  id serial primary key,
  submission_id integer not null references public.submissions(id) on delete cascade,
  actor_id integer references public.users(id) on delete set null,
  actor_name varchar(255),
  type varchar(40) not null,
  from_value varchar(255),
  to_value varchar(255),
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists ticket_events_submission_idx on public.ticket_events(submission_id, created_at desc);

create table if not exists public.payments (
  id serial primary key,
  submission_id integer not null references public.submissions(id) on delete cascade,
  amount_ghs numeric(10,2) not null,
  method varchar(40) not null,
  status varchar(20) not null default 'paid',
  reference varchar(120),
  note text,
  recorded_by integer references public.users(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_submission_idx on public.payments(submission_id);

create table if not exists public.saved_filters (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  name varchar(80) not null,
  scope varchar(40) not null default 'tickets',
  query jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists saved_filters_user_idx on public.saved_filters(user_id, scope);

-- ---------------------------------------------------------------------------
-- 13. Row Level Security. Idempotent — safe to re-run.
--
-- The Next.js server connects as postgres and BYPASSES RLS, so server APIs
-- keep working unchanged. These policies govern direct browser/PostgREST
-- access (public chat, dashboard realtime, portal reads):
--   * anon: public chat rows only, approved testimonials, enabled chatbot
--     replies. (Chat has no login identity yet, so anon chat access stays
--     permissive — tighten when chat moves behind server APIs.)
--   * authenticated staff (super_admin/admin/leads/field_specialist):
--     dashboard tables; specialists only rows tied to their own tickets.
--   * secrets tables (audit_logs, auth_rate_limits, chatbot_misses,
--     staff_accounts): RLS on, no policies — server-only.
-- Storage bucket policies are intentionally NOT changed here (public chat
-- uploads depend on the current uploads-bucket setup); review separately.
-- ---------------------------------------------------------------------------

create or replace function public.current_app_user_id()
returns integer language sql stable security definer set search_path = public as $$
  select id from public.users where auth_id = auth.uid()::text limit 1
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.users
    where auth_id = auth.uid()::text and status = 'active'
      and role in ('super_admin', 'admin', 'academic_lead', 'it_graphics_lead', 'field_specialist')
  )
$$;

create or replace function public.is_admin_plus()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.users
    where auth_id = auth.uid()::text and status = 'active'
      and role in ('super_admin', 'admin', 'academic_lead', 'it_graphics_lead')
  )
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.users
    where auth_id = auth.uid()::text and status = 'active' and role = 'super_admin'
  )
$$;

alter table public.users enable row level security;
alter table public.settings enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.uploads enable row level security;
alter table public.submissions enable row level security;
alter table public.announcements enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.staff_accounts enable row level security;
alter table public.chatbot_replies enable row level security;
alter table public.chatbot_misses enable row level security;
alter table public.notifications enable row level security;
alter table public.complaints enable row level security;
alter table public.testimonials enable row level security;
alter table public.flagged_contacts enable row level security;
alter table public.audit_logs enable row level security;
alter table public.auth_rate_limits enable row level security;
alter table public.ticket_notes enable row level security;
alter table public.ticket_events enable row level security;
alter table public.payments enable row level security;
alter table public.saved_filters enable row level security;

revoke all on public.audit_logs, public.auth_rate_limits, public.chatbot_misses, public.staff_accounts from anon, authenticated;
grant select on public.users, public.settings to authenticated;
grant select, insert, update on public.conversations, public.messages to anon;
grant select, insert, update, delete on public.conversations, public.messages, public.uploads to authenticated;
grant select, insert on public.uploads to anon;
grant select, delete on public.submissions to authenticated;
grant select on public.announcements to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select on public.chatbot_replies to anon, authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, update on public.complaints to authenticated;
grant select on public.testimonials to anon, authenticated;
grant select, insert, delete on public.flagged_contacts to authenticated;
grant select on public.ticket_notes, public.ticket_events, public.payments to authenticated;
grant select, insert, update, delete on public.saved_filters to authenticated;

-- users: own row, plus staff can read the directory. Writes stay server-side.
drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users for select to authenticated
  using (auth_id = auth.uid()::text);
drop policy if exists users_select_staff on public.users;
create policy users_select_staff on public.users for select to authenticated
  using (public.is_staff());

-- settings: staff only (row holds bot token / private keys).
drop policy if exists settings_select_staff on public.settings;
create policy settings_select_staff on public.settings for select to authenticated
  using (public.is_staff());

-- conversations/messages: public chat (anon) + signed-in portal users.
drop policy if exists conversations_anon_all on public.conversations;
create policy conversations_anon_all on public.conversations for all to anon
  using (true) with check (true);
drop policy if exists conversations_auth_all on public.conversations;
create policy conversations_auth_all on public.conversations for all to authenticated
  using (true) with check (true);
drop policy if exists messages_anon_all on public.messages;
create policy messages_anon_all on public.messages for all to anon
  using (true) with check (true);
drop policy if exists messages_auth_all on public.messages;
create policy messages_auth_all on public.messages for all to authenticated
  using (true) with check (true);

-- uploads rows: chat attachments (anon insert/read), portal users full rows.
drop policy if exists uploads_anon_read_insert on public.uploads;
create policy uploads_anon_read_insert on public.uploads for select to anon using (true);
drop policy if exists uploads_anon_insert on public.uploads;
create policy uploads_anon_insert on public.uploads for insert to anon with check (true);
drop policy if exists uploads_auth_all on public.uploads;
create policy uploads_auth_all on public.uploads for all to authenticated
  using (true) with check (true);

-- submissions (tickets): admins/leads see all, specialists only their own.
-- Reads/writes normally go through server APIs (postgres bypasses RLS);
-- the browser delete path (super admin) is covered by the owner policy.
drop policy if exists submissions_select_staff on public.submissions;
create policy submissions_select_staff on public.submissions for select to authenticated
  using (
    public.is_admin_plus()
    or (public.is_staff() and assigned_to = public.current_app_user_id())
  );
drop policy if exists submissions_delete_owner on public.submissions;
create policy submissions_delete_owner on public.submissions for delete to authenticated
  using (public.is_owner());

-- announcements: any signed-in portal user reads; writes via server API.
drop policy if exists announcements_select_auth on public.announcements;
create policy announcements_select_auth on public.announcements for select to authenticated
  using (true);

-- push subscriptions: own devices only.
drop policy if exists push_select_own on public.push_subscriptions;
create policy push_select_own on public.push_subscriptions for select to authenticated
  using (user_id = public.current_app_user_id());
drop policy if exists push_insert_own on public.push_subscriptions;
create policy push_insert_own on public.push_subscriptions for insert to authenticated
  with check (user_id = public.current_app_user_id());
drop policy if exists push_update_own on public.push_subscriptions;
create policy push_update_own on public.push_subscriptions for update to authenticated
  using (user_id = public.current_app_user_id()) with check (user_id = public.current_app_user_id());
drop policy if exists push_delete_own on public.push_subscriptions;
create policy push_delete_own on public.push_subscriptions for delete to authenticated
  using (user_id = public.current_app_user_id());

-- chatbot replies: public reads enabled replies; staff read all.
drop policy if exists chatbot_replies_select_public on public.chatbot_replies;
create policy chatbot_replies_select_public on public.chatbot_replies for select to anon
  using (enabled = true);
drop policy if exists chatbot_replies_select_staff on public.chatbot_replies;
create policy chatbot_replies_select_staff on public.chatbot_replies for select to authenticated
  using (public.is_staff());

-- notifications: own rows; read/mark-read only (creation is server-side).
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = public.current_app_user_id());
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = public.current_app_user_id()) with check (user_id = public.current_app_user_id());

-- complaints: own complaints; admins/leads see and update all.
drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints for select to authenticated
  using (public.is_admin_plus() or user_id = public.current_app_user_id());
drop policy if exists complaints_insert on public.complaints;
create policy complaints_insert on public.complaints for insert to authenticated
  with check (user_id is null or user_id = public.current_app_user_id());
drop policy if exists complaints_update on public.complaints;
create policy complaints_update on public.complaints for update to authenticated
  using (public.is_admin_plus()) with check (public.is_admin_plus());

-- testimonials: public reads approved only; staff read all; writes via API.
drop policy if exists testimonials_select_public on public.testimonials;
create policy testimonials_select_public on public.testimonials for select to anon
  using (status = 'approved');
drop policy if exists testimonials_select_staff on public.testimonials;
create policy testimonials_select_staff on public.testimonials for select to authenticated
  using (public.is_staff());

-- flagged contacts: admins/leads manage (also covered by server API).
drop policy if exists flagged_all_admin on public.flagged_contacts;
create policy flagged_all_admin on public.flagged_contacts for all to authenticated
  using (public.is_admin_plus()) with check (public.is_admin_plus());

-- ticket notes: admins/leads read (internal notes are admin-only in the API).
drop policy if exists ticket_notes_select_admin on public.ticket_notes;
create policy ticket_notes_select_admin on public.ticket_notes for select to authenticated
  using (public.is_admin_plus());

-- ticket events: admins/leads all; specialists only their own tickets' events.
drop policy if exists ticket_events_select on public.ticket_events;
create policy ticket_events_select on public.ticket_events for select to authenticated
  using (
    public.is_admin_plus()
    or exists (
      select 1 from public.submissions s
      where s.id = ticket_events.submission_id and s.assigned_to = public.current_app_user_id()
    )
  );

-- payments: admins/leads read only via browser; writes via server API.
drop policy if exists payments_select_admin on public.payments;
create policy payments_select_admin on public.payments for select to authenticated
  using (public.is_admin_plus());

-- saved filters: own rows only.
drop policy if exists saved_filters_own_all on public.saved_filters;
create policy saved_filters_own_all on public.saved_filters for all to authenticated
  using (user_id = public.current_app_user_id()) with check (user_id = public.current_app_user_id());

-- staff_accounts, chatbot_misses, audit_logs, auth_rate_limits:
-- RLS enabled above with NO policies and grants revoked = server-only.

-- Verify after running:
--   select tablename, rowsecurity from pg_tables
--   where schemaname = 'public' order by tablename;
-- Every table above should show rowsecurity = true.

-- ---------------------------------------------------------------------------
-- 14. Group 1 (business insight): intake source tracking. Idempotent.
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists source varchar(80);
alter table public.submissions add column if not exists campaign varchar(120);
create index if not exists submissions_source_idx on public.submissions(source);
create index if not exists submissions_created_idx on public.submissions(created_at desc);

-- ---------------------------------------------------------------------------
-- 15. Group 2 (workflow): integrity flag, canned replies, operations config.
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists integrity_flag boolean not null default false;
alter table public.submissions add column if not exists integrity_reason text;
alter table public.submissions add column if not exists integrity_reviewed_at timestamptz;
alter table public.submissions add column if not exists integrity_reviewed_by integer references public.users(id) on delete set null;
alter table public.settings add column if not exists operations_config jsonb;

create table if not exists public.canned_replies (
  id serial primary key,
  title varchar(120) not null,
  body text not null,
  is_active boolean not null default true,
  sort integer not null default 0,
  created_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.canned_replies enable row level security;
grant select on public.canned_replies to authenticated;
drop policy if exists canned_select_staff on public.canned_replies;
create policy canned_select_staff on public.canned_replies for select to authenticated
  using (public.is_staff());

insert into public.canned_replies (title, body, sort)
select 'Quote sent', 'Hello, here is your quote for ticket {{ticket_id}}: GHS {{price}}. Reply to confirm and we will get started before {{deadline}}.', 1
where not exists (select 1 from public.canned_replies where title = 'Quote sent');
insert into public.canned_replies (title, body, sort)
select 'Need more details', 'Thanks for your brief on ticket {{ticket_id}}. Could you share a little more detail about your topic, deadline and any materials you already have? That will help us quote accurately.', 2
where not exists (select 1 from public.canned_replies where title = 'Need more details');
insert into public.canned_replies (title, body, sort)
select 'Delivered', 'Your work for ticket {{ticket_id}} is ready for review. Please take a look and let us know if you would like any changes — we are happy to talk through them.', 3
where not exists (select 1 from public.canned_replies where title = 'Delivered');
insert into public.canned_replies (title, body, sort)
select 'Revision request', 'Thanks — we have noted your revision request for ticket {{ticket_id}}. We will work through your requested changes and update you shortly.', 4
where not exists (select 1 from public.canned_replies where title = 'Revision request');
insert into public.canned_replies (title, body, sort)
select 'Guidance only — not finished work', 'Thank you for contacting Gemini Nexus. We offer guidance, structuring, debugging and formatting support, and we do not complete finished work for submission as your own. We would be glad to help you understand, plan and improve your own work — please let us know if that would help.', 5
where not exists (select 1 from public.canned_replies where title = 'Guidance only — not finished work');
insert into public.canned_replies (title, body, sort)
select 'Polite decline', 'Thank you for getting in touch about ticket {{ticket_id}}. We are not able to take this one on right now, but we appreciate you thinking of us and wish you well with your studies.', 6
where not exists (select 1 from public.canned_replies where title = 'Polite decline');

-- ---------------------------------------------------------------------------
-- 16. Group 3 (money): refunds/disputes. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists refund_status varchar(20) not null default 'none';
alter table public.submissions add column if not exists refund_amount_ghs numeric(10,2);
alter table public.submissions add column if not exists refund_reason text;
alter table public.submissions add column if not exists refunded_at timestamptz;
alter table public.submissions add column if not exists refunded_by integer references public.users(id) on delete set null;

-- ---------------------------------------------------------------------------
-- 17. Group 4 (care & compliance): consent log + satisfaction ratings.
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
alter table public.submissions add column if not exists consent_at timestamptz;
alter table public.submissions add column if not exists consent_version varchar(20);

create table if not exists public.ticket_ratings (
  id serial primary key,
  submission_id integer not null unique references public.submissions(id) on delete cascade,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now()
);
alter table public.ticket_ratings enable row level security;
grant select on public.ticket_ratings to authenticated;
drop policy if exists ticket_ratings_select_staff on public.ticket_ratings;
create policy ticket_ratings_select_staff on public.ticket_ratings for select to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 18. AI agents (shared infrastructure): run log, suggestions, digests,
--     server-only secrets, agent config. Idempotent — safe to re-run.
-- agent_secrets intentionally has NO policies/grants for anon or
-- authenticated: only the server (postgres) role can read the API key.
-- ---------------------------------------------------------------------------
alter table public.settings add column if not exists agent_config jsonb;

create table if not exists public.agent_runs (
  id serial primary key,
  agent varchar(40) not null,
  user_id integer references public.users(id) on delete set null,
  input_summary text,
  tools jsonb,
  output_summary text,
  model varchar(120),
  tokens_in integer,
  tokens_out integer,
  cost_usd numeric(10,6),
  duration_ms integer,
  status varchar(20) not null,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists agent_runs_created_idx on public.agent_runs(created_at desc);
create index if not exists agent_runs_agent_idx on public.agent_runs(agent, created_at desc);

create table if not exists public.agent_suggestions (
  id serial primary key,
  agent varchar(40) not null,
  submission_id integer references public.submissions(id) on delete cascade,
  kind varchar(40) not null,
  payload jsonb not null,
  status varchar(20) not null default 'pending',
  created_by integer references public.users(id) on delete set null,
  decided_by integer references public.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists agent_suggestions_status_idx on public.agent_suggestions(status, created_at desc);

create table if not exists public.morning_digests (
  id serial primary key,
  digest_date date not null unique,
  content text not null,
  stats jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_secrets (
  id serial primary key,
  key varchar(80) not null unique,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.agent_runs enable row level security;
alter table public.agent_suggestions enable row level security;
alter table public.morning_digests enable row level security;
alter table public.agent_secrets enable row level security;
revoke all on public.agent_secrets from anon, authenticated;

grant select on public.agent_runs, public.agent_suggestions, public.morning_digests to authenticated;
drop policy if exists agent_runs_select_staff on public.agent_runs;
create policy agent_runs_select_staff on public.agent_runs for select to authenticated
  using (public.is_staff());
drop policy if exists agent_suggestions_select_staff on public.agent_suggestions;
create policy agent_suggestions_select_staff on public.agent_suggestions for select to authenticated
  using (public.is_staff());
drop policy if exists morning_digests_select_staff on public.morning_digests;
create policy morning_digests_select_staff on public.morning_digests for select to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 19. Participation modes (Referrer / Worker): mode statuses separate from
--     the derived system role, locked payout details, referral clicks,
--     self-referral flag. Existing users backfilled from their current role
--     (agents default to approved Referrer). Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
alter table public.users add column if not exists referrer_status varchar(20) not null default 'none';
alter table public.users add column if not exists worker_status varchar(20) not null default 'none';
alter table public.users add column if not exists worker_profile jsonb;
alter table public.users add column if not exists referrer_profile jsonb;
alter table public.users add column if not exists commission_rate_percent numeric(5,2);
alter table public.users add column if not exists specialist_rate_percent numeric(5,2);
alter table public.users add column if not exists application_note text;

alter table public.submissions add column if not exists self_referral_flag boolean not null default false;
alter table public.submissions add column if not exists self_referral_reason text;

create table if not exists public.payout_details (
  id serial primary key,
  user_id integer not null unique references public.users(id) on delete cascade,
  method varchar(40) not null default 'Mobile Money',
  number text not null,
  updated_at timestamptz not null default now()
);
alter table public.payout_details enable row level security;
revoke all on public.payout_details from anon, authenticated;

create table if not exists public.referral_clicks (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  code varchar(40) not null,
  created_at timestamptz not null default now()
);
create index if not exists referral_clicks_user_idx on public.referral_clicks(user_id, created_at desc);
alter table public.referral_clicks enable row level security;
grant select on public.referral_clicks to authenticated;
drop policy if exists referral_clicks_select_staff on public.referral_clicks;
create policy referral_clicks_select_staff on public.referral_clicks for select to authenticated
  using (public.is_staff());

-- Backfill modes from current roles (existing agents keep working as Referrers).
update public.users set referrer_status = 'approved'
  where role = 'agent' and referrer_status = 'none';
update public.users set worker_status = 'approved'
  where role = 'field_specialist' and worker_status = 'none';
update public.users set referrer_status = 'approved', worker_status = 'approved'
  where role in ('super_admin', 'admin', 'academic_lead', 'it_graphics_lead')
    and referrer_status = 'none' and worker_status = 'none';

-- Move MoMo payout details out of the readable profile JSON into the locked table.
insert into public.payout_details (user_id, method, number)
select id, coalesce(nullif(profile->>'momoNetwork', ''), 'Mobile Money'), profile->>'momoNumber'
from public.users
where profile is not null and coalesce(profile->>'momoNumber', '') <> ''
on conflict (user_id) do nothing;
update public.users
set profile = profile - 'momoNumber' - 'momoNetwork'
where profile is not null and profile ? 'momoNumber';

-- ---------------------------------------------------------------------------
-- 20. Manual + copilot feedback. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.manual_feedback (
  id serial primary key,
  slug varchar(80) not null,
  audience varchar(20) not null,
  helpful boolean not null,
  reason text,
  user_id integer references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.copilot_feedback (
  id serial primary key,
  user_id integer references public.users(id) on delete set null,
  question text not null,
  answer text,
  rating varchar(20) not null,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.manual_feedback enable row level security;
alter table public.copilot_feedback enable row level security;
grant select on public.manual_feedback, public.copilot_feedback to authenticated;
drop policy if exists manual_feedback_select_staff on public.manual_feedback;
create policy manual_feedback_select_staff on public.manual_feedback for select to authenticated
  using (public.is_staff());
drop policy if exists copilot_feedback_select_staff on public.copilot_feedback;
create policy copilot_feedback_select_staff on public.copilot_feedback for select to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 21. Stage 0 self-heal: re-assert every core column the code selects
--     (covers databases created from older dumps), schema_migrations ledger,
--     leaderboard nomination fields. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.schema_migrations (
  section varchar(10) primary key,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;

alter table public.submissions add column if not exists ticket_id varchar(20);
alter table public.submissions add column if not exists category varchar(50);
alter table public.submissions add column if not exists service_type varchar(100);
alter table public.submissions add column if not exists title varchar(120);
alter table public.submissions add column if not exists scope varchar(50);
alter table public.submissions add column if not exists urgency varchar(50);
alter table public.submissions add column if not exists client_contact varchar(50);
alter table public.submissions add column if not exists brief_details text;
alter table public.submissions add column if not exists file_urls text;
alter table public.submissions add column if not exists status varchar(30);
alter table public.submissions add column if not exists assigned_to integer;
alter table public.submissions add column if not exists referred_by integer;
alter table public.submissions add column if not exists price_ghs numeric(10,2);
alter table public.submissions add column if not exists commission_ghs numeric(10,2);
alter table public.submissions add column if not exists referral_commission_ghs numeric(10,2);
alter table public.submissions add column if not exists upline_agent_id integer;
alter table public.submissions add column if not exists revision_count integer;
alter table public.submissions add column if not exists client_signoff_at timestamp;
alter table public.submissions add column if not exists commission_status varchar(20);
alter table public.submissions add column if not exists override_ghs numeric(10,2);
alter table public.submissions add column if not exists assigned_at timestamp;
alter table public.submissions add column if not exists paid_at timestamp;
alter table public.submissions add column if not exists handoff_note text;
alter table public.submissions add column if not exists handoff_at timestamp;
alter table public.submissions add column if not exists qa_checklist jsonb;
alter table public.submissions add column if not exists qa_signed_off_at timestamp;
alter table public.submissions add column if not exists specialist_fee_ghs numeric(10,2);
alter table public.submissions add column if not exists quote_net_margin_ghs numeric(10,2);
alter table public.submissions add column if not exists payout_reference varchar(120);
alter table public.submissions add column if not exists settlement_date timestamp;
alter table public.submissions add column if not exists due_at timestamp;
alter table public.submissions add column if not exists quote_lane varchar(100);
alter table public.submissions add column if not exists quote_hours numeric(6,2);
alter table public.submissions add column if not exists quote_pages numeric(6,2);
alter table public.submissions add column if not exists quote_deadline varchar(80);
alter table public.submissions add column if not exists quote_breakdown jsonb;
alter table public.submissions add column if not exists quote_sent_at timestamp;
alter table public.submissions add column if not exists payment_method varchar(40);
alter table public.submissions add column if not exists source varchar(80);
alter table public.submissions add column if not exists campaign varchar(120);
alter table public.submissions add column if not exists integrity_flag boolean not null default false;
alter table public.submissions add column if not exists integrity_reason text;
alter table public.submissions add column if not exists integrity_reviewed_at timestamptz;
alter table public.submissions add column if not exists integrity_reviewed_by integer;
alter table public.submissions add column if not exists refund_status varchar(20);
alter table public.submissions add column if not exists refund_amount_ghs numeric(10,2);
alter table public.submissions add column if not exists refund_reason text;
alter table public.submissions add column if not exists refunded_at timestamptz;
alter table public.submissions add column if not exists refunded_by integer;
alter table public.submissions add column if not exists consent_at timestamptz;
alter table public.submissions add column if not exists consent_version varchar(20);
alter table public.submissions add column if not exists self_referral_flag boolean not null default false;
alter table public.submissions add column if not exists self_referral_reason text;
alter table public.submissions add column if not exists created_at timestamp;
alter table public.users add column if not exists auth_id varchar(255);
alter table public.users add column if not exists email varchar(255);
alter table public.users add column if not exists name varchar(255);
alter table public.users add column if not exists avatar text;
alter table public.users add column if not exists role varchar(50);
alter table public.users add column if not exists status varchar(20);
alter table public.users add column if not exists field varchar(30);
alter table public.users add column if not exists referral_code varchar(20);
alter table public.users add column if not exists parent_agent_id integer;
alter table public.users add column if not exists profile jsonb;
alter table public.users add column if not exists onboarded_at timestamp;
alter table public.users add column if not exists signup_notified boolean not null default false;
alter table public.users add column if not exists referrer_status varchar(20);
alter table public.users add column if not exists worker_status varchar(20);
alter table public.users add column if not exists worker_profile jsonb;
alter table public.users add column if not exists referrer_profile jsonb;
alter table public.users add column if not exists commission_rate_percent numeric(5,2);
alter table public.users add column if not exists specialist_rate_percent numeric(5,2);
alter table public.users add column if not exists application_note text;
alter table public.users add column if not exists created_at timestamp;
alter table public.users add column if not exists updated_at timestamp;
alter table public.settings add column if not exists whatsapp_number varchar(20);
alter table public.settings add column if not exists telegram_username varchar(50);
alter table public.settings add column if not exists instagram_username varchar(50);
alter table public.settings add column if not exists snapchat_username varchar(50);
alter table public.settings add column if not exists contact_email varchar(120);
alter table public.settings add column if not exists telegram_bot_token text;
alter table public.settings add column if not exists telegram_chat_id varchar(50);
alter table public.settings add column if not exists file_retention_days integer;
alter table public.settings add column if not exists chat_greeting text;
alter table public.settings add column if not exists chat_away_message text;
alter table public.settings add column if not exists visit_alert_at timestamptz;
alter table public.settings add column if not exists auto_reply_enabled boolean not null default false;
alter table public.settings add column if not exists commission_percent numeric(5,2);
alter table public.settings add column if not exists vapid_public_key text;
alter table public.settings add column if not exists vapid_private_key text;
alter table public.settings add column if not exists logo_url text;
alter table public.settings add column if not exists favicon_url text;
alter table public.settings add column if not exists operations_config jsonb;
alter table public.settings add column if not exists agent_config jsonb;
alter table public.settings add column if not exists pricing_config jsonb;
alter table public.settings add column if not exists notification_config jsonb;
alter table public.settings add column if not exists updated_at timestamp;

alter table public.users add column if not exists nominated_at timestamptz;
alter table public.users add column if not exists nominated_by integer references public.users(id) on delete set null;
alter table public.users add column if not exists nomination_reason text;

insert into public.schema_migrations (section) values
  ('12'), ('13'), ('14'), ('15'), ('16'), ('17'), ('18'), ('19'), ('20'), ('21')
on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 22. Role architecture core (data-driven roles/capabilities, assignments,
--     grants, policy versions). Seeded from the current matrix; the engine
--     stays behind rolesEngineEnabled (off) until the comparison report is clean.
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.capabilities (
  key varchar(80) primary key, label varchar(120) not null, description text,
  risk varchar(20) not null default 'low', protected_flag boolean not null default false
);
create table if not exists public.roles (
  key varchar(60) primary key, label varchar(120) not null,
  track varchar(30) not null default 'staff', rank integer not null default 0,
  system_flag boolean not null default false, description text,
  active_flag boolean not null default true,
  default_landing varchar(60) not null default 'Overview', home_cards jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.role_capabilities (
  role_key varchar(60) not null references public.roles(key) on delete cascade,
  capability_key varchar(80) not null references public.capabilities(key) on delete cascade,
  scope varchar(20) not null default 'all',
  constraints jsonb not null default '{}'::jsonb,
  primary key (role_key, capability_key)
);
create table if not exists public.user_role_assignments (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  role_key varchar(60) not null references public.roles(key) on delete restrict,
  source varchar(20) not null default 'appointed',
  status varchar(20) not null default 'active',
  starts_at timestamptz, ends_at timestamptz,
  granted_by integer references public.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists user_role_assignments_user_idx on public.user_role_assignments(user_id, status);
create table if not exists public.permission_grants (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  capability_key varchar(80) not null references public.capabilities(key) on delete cascade,
  scope varchar(20) not null default 'own',
  constraints jsonb not null default '{}'::jsonb,
  reason text not null,
  approver_id integer references public.users(id) on delete set null,
  starts_at timestamptz not null default now(), expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists permission_grants_user_idx on public.permission_grants(user_id, expires_at);
create table if not exists public.policy_versions (
  id serial primary key,
  snapshot jsonb not null,
  reason text not null,
  created_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.users add column if not exists referrer_level varchar(30);
alter table public.users add column if not exists worker_level varchar(30);
alter table public.capabilities enable row level security;
alter table public.roles enable row level security;
alter table public.role_capabilities enable row level security;
alter table public.user_role_assignments enable row level security;
alter table public.permission_grants enable row level security;
alter table public.policy_versions enable row level security;
grant select on public.capabilities, public.roles, public.role_capabilities, public.user_role_assignments, public.permission_grants, public.policy_versions to authenticated;
drop policy if exists capabilities_select_staff on public.capabilities;
create policy capabilities_select_staff on public.capabilities for select to authenticated using (public.is_staff());
drop policy if exists roles_select_staff on public.roles;
create policy roles_select_staff on public.roles for select to authenticated using (public.is_staff());
drop policy if exists role_capabilities_select_staff on public.role_capabilities;
create policy role_capabilities_select_staff on public.role_capabilities for select to authenticated using (public.is_staff());
drop policy if exists user_role_assignments_select_staff on public.user_role_assignments;
create policy user_role_assignments_select_staff on public.user_role_assignments for select to authenticated using (public.is_staff());
drop policy if exists permission_grants_select_staff on public.permission_grants;
create policy permission_grants_select_staff on public.permission_grants for select to authenticated using (public.is_staff());
drop policy if exists policy_versions_select_staff on public.policy_versions;
create policy policy_versions_select_staff on public.policy_versions for select to authenticated using (public.is_staff());
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.view','View tickets','See ticket lists and details within scope.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.update','Update tickets','Change status, deadlines and handoff fields.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.assign','Assign tickets','Assign or reassign tickets to people.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.quote','Build quotes','Create or change ticket quotes and prices.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.notes','Internal notes','Write internal-only notes on tickets.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.attachments','Manage attachments','Add or remove ticket attachments.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('clients.view','View clients','See client list and ticket history (coded).','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('clients.reveal','Reveal contact details','See full client contact details (logged).','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('clients.delete_data','Delete client data','Erase a client''s personal details and brief text.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('specialists.view','View specialists','See specialist workload and performance.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('reports.view','View reports','Revenue, pipeline and headline KPIs.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('reports.sources','Source attribution reports','Briefs and revenue by source/campaign.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('reports.margin','Margin reports','Per-ticket, lane and specialist margin.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ratings.view','View ratings','Client satisfaction averages and comments.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('exports.run','Run exports','Download CSV/JSON exports of business data.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('users.export','Export user accounts','Download the staff accounts export.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('users.manage','Manage users','Create, approve and edit user accounts.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('applications.review','Review applications','Approve, reject or ask applicants for more information.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('audit.view','View audit log','Read the security audit trail.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('settings.pricing','Pricing settings','Lane rates, level/deadline multipliers, citation fee.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('settings.notifications','Notification settings','Alert toggles, recipients and webhooks.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('settings.retention','Retention settings','How long closed-ticket personal data is kept.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('settings.commission_global','Global commission rate','The default commission percentage for everyone.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('settings.roles','Roles and policies','Edit roles, capabilities and promotion rules.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.payments','Record payments','Record client payments on tickets.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.receipts','Download receipts','Issue PDF receipts for paid tickets.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.refunds','Refunds and disputes','Mark tickets refunded/disputed within limits.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.payouts','Agent commission payouts','MoMo payout batch for agent commissions.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.specialist_payouts','Specialist fee payouts','Settle specialist fees.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.revenue_view','Revenue figures','See revenue totals in reports and copilot.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('inbox.view','View inboxes','Feedback queue and live chat oversight.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('chat.reply','Reply in live chat','Send client-facing chat replies (staff surfaces).','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('announcements.post','Post announcements','Publish announcements to staff/agents.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.copilot','Use the copilot','Ask the read-only admin copilot questions.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.intake_config','AI intake configuration','Change intake agent prompt behaviour settings.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.keys','AI API keys','Add, rotate or remove provider API keys.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.kill_switch','AI kill switch','Pause or resume all AI agents.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.runs_view','View agent runs','Agent run log, usage and cost.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('referrals.view','View own referrals','Own link clicks, briefs and paid jobs.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('earnings.view','View own earnings','Own commission and payout history.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('data.delete','Permanent data deletion','Permanently delete records.','critical',true) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('owner','Owner','staff',100,true,'Full control of the platform, including critical capabilities.',true,'Overview','["kpis", "alerts", "digest"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('admin','Admin','staff',80,true,'Everything except critical capabilities.',true,'Overview','["kpis", "alerts", "digest"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('lane_lead_academic','Lane Lead — Academic','staff',60,true,'Admin within the Academic lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('lane_lead_media','Lane Lead — Media','staff',60,true,'Admin within the Media lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('lane_lead_technical','Lane Lead — Technical','staff',60,true,'Admin within the Technical lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('finance','Finance','staff',40,false,'Payments, refunds within limits, payouts, receipts and revenue reports. No brief text or client contact.',false,'Reports','["revenue", "payouts"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('support','Support','staff',30,false,'Chats, ticket status views, canned replies and FAQ gaps. No money, no exports.',false,'Inboxes','["inboxes"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('marketing','Marketing','staff',30,false,'Sources, attribution and anonymised stats. No client data.',false,'Reports','["sources"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('auditor','Auditor','staff',30,false,'Read-only audit log and reports. Always time-boxed.',false,'Audit log','["audit"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('specialist','Specialist','work',50,true,'Assigned tickets only, with a limited fee view.',true,'My tickets','["tickets", "digest"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('trainee_specialist','Trainee specialist','work',20,false,'Assigned simple tickets under review. Template role.',false,'My tickets','["tickets"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('referrer','Referrer','community',40,true,'Own referral link, clicks, briefs, earnings and share kit.',true,'Overview','["referrals", "earnings"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('community_admin','Community Admin','community',70,true,'Earned role: helps run the referral community. No client contact, money, exports, pricing or settings.',false,'Overview','["referrals", "leaderboard"]'::jsonb) on conflict (key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.update','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.assign','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.quote','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.notes','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.attachments','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','clients.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','clients.reveal','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','clients.delete_data','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','specialists.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','reports.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','reports.sources','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','reports.margin','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ratings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','exports.run','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','users.export','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','users.manage','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','applications.review','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','audit.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','settings.pricing','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','settings.notifications','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','settings.retention','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','settings.commission_global','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','settings.roles','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.payments','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.receipts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.refunds','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.payouts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.specialist_payouts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.revenue_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','inbox.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','chat.reply','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','announcements.post','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.intake_config','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.keys','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.kill_switch','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.runs_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','referrals.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','earnings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','data.delete','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.update','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.assign','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.quote','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.notes','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.attachments','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','clients.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','clients.reveal','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','specialists.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','reports.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','reports.sources','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','reports.margin','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','ratings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','exports.run','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','users.manage','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','applications.review','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','audit.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','settings.pricing','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','settings.notifications','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.payments','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.receipts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.refunds','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.payouts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.specialist_payouts','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.revenue_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','inbox.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','chat.reply','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','announcements.post','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','ai.intake_config','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','ai.runs_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','referrals.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','earnings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.update','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.assign','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.quote','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.notes','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.attachments','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','clients.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','specialists.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','reports.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','ratings.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','inbox.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','chat.reply','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','announcements.post','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','ai.copilot','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','referrals.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','earnings.view','lane','{"lane": "academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.update','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.assign','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.quote','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.notes','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.attachments','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','clients.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','specialists.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','reports.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','ratings.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','inbox.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','chat.reply','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','announcements.post','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','ai.copilot','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','referrals.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','earnings.view','lane','{"lane": "media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.update','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.assign','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.quote','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.notes','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.attachments','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','clients.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','specialists.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','reports.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','ratings.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','inbox.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','chat.reply','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','announcements.post','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','ai.copilot','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','referrals.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','earnings.view','lane','{"lane": "systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.payments','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.receipts','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.payouts','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.specialist_payouts','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','reports.view','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.revenue_view','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','ai.copilot','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','money.refunds','all','{"refundLimitGhs": 500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','inbox.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','chat.reply','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','tickets.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','ai.runs_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('marketing','reports.sources','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('marketing','reports.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('marketing','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('auditor','audit.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('auditor','reports.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('auditor','ratings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','tickets.view','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','tickets.update','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','tickets.notes','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','tickets.attachments','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','ai.copilot','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','referrals.view','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','earnings.view','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('trainee_specialist','tickets.view','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('trainee_specialist','tickets.update','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('referrer','referrals.view','own','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('referrer','earnings.view','own','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','inbox.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','chat.reply','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','tickets.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','applications.review','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','announcements.post','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','referrals.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','earnings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','specialists.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
-- Backfill assignments from current roles (appointed).
insert into public.user_role_assignments (user_id, role_key, source, status)
select u.id, case u.role
  when 'super_admin' then 'owner'
  when 'admin' then 'admin'
  when 'academic_lead' then 'admin'
  when 'it_graphics_lead' then 'admin'
  when 'field_specialist' then 'specialist'
  when 'agent' then 'referrer'
  else 'referrer' end, 'appointed', 'active'
from public.users u
where u.role is not null
  and not exists (select 1 from public.user_role_assignments a where a.user_id = u.id and a.role_key = case u.role
    when 'super_admin' then 'owner' when 'admin' then 'admin' when 'academic_lead' then 'admin'
    when 'it_graphics_lead' then 'admin' when 'field_specialist' then 'specialist' else 'referrer' end);
insert into public.policy_versions (snapshot, reason) select '{"capabilities": [{"key": "tickets.view", "risk": "low", "protected": false}, {"key": "tickets.update", "risk": "medium", "protected": false}, {"key": "tickets.assign", "risk": "high", "protected": false}, {"key": "tickets.quote", "risk": "high", "protected": false}, {"key": "tickets.notes", "risk": "low", "protected": false}, {"key": "tickets.attachments", "risk": "low", "protected": false}, {"key": "clients.view", "risk": "medium", "protected": false}, {"key": "clients.reveal", "risk": "high", "protected": false}, {"key": "clients.delete_data", "risk": "critical", "protected": true}, {"key": "specialists.view", "risk": "low", "protected": false}, {"key": "reports.view", "risk": "medium", "protected": false}, {"key": "reports.sources", "risk": "medium", "protected": false}, {"key": "reports.margin", "risk": "medium", "protected": false}, {"key": "ratings.view", "risk": "low", "protected": false}, {"key": "exports.run", "risk": "high", "protected": false}, {"key": "users.export", "risk": "critical", "protected": true}, {"key": "users.manage", "risk": "high", "protected": false}, {"key": "applications.review", "risk": "high", "protected": false}, {"key": "audit.view", "risk": "medium", "protected": false}, {"key": "settings.pricing", "risk": "high", "protected": false}, {"key": "settings.notifications", "risk": "medium", "protected": false}, {"key": "settings.retention", "risk": "critical", "protected": true}, {"key": "settings.commission_global", "risk": "critical", "protected": true}, {"key": "settings.roles", "risk": "critical", "protected": true}, {"key": "money.payments", "risk": "high", "protected": false}, {"key": "money.receipts", "risk": "medium", "protected": false}, {"key": "money.refunds", "risk": "high", "protected": false}, {"key": "money.payouts", "risk": "high", "protected": false}, {"key": "money.specialist_payouts", "risk": "high", "protected": false}, {"key": "money.revenue_view", "risk": "medium", "protected": false}, {"key": "inbox.view", "risk": "medium", "protected": false}, {"key": "chat.reply", "risk": "medium", "protected": false}, {"key": "announcements.post", "risk": "medium", "protected": false}, {"key": "ai.copilot", "risk": "low", "protected": false}, {"key": "ai.intake_config", "risk": "high", "protected": false}, {"key": "ai.keys", "risk": "critical", "protected": true}, {"key": "ai.kill_switch", "risk": "critical", "protected": true}, {"key": "ai.runs_view", "risk": "low", "protected": false}, {"key": "referrals.view", "risk": "low", "protected": false}, {"key": "earnings.view", "risk": "low", "protected": false}, {"key": "data.delete", "risk": "critical", "protected": true}], "roles": ["owner", "admin", "lane_lead_academic", "lane_lead_media", "lane_lead_technical", "finance", "support", "marketing", "auditor", "specialist", "trainee_specialist", "referrer", "community_admin"], "grants": [{"role": "owner", "capability": "tickets.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "tickets.update", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "tickets.assign", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "tickets.quote", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "tickets.notes", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "tickets.attachments", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "clients.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "clients.reveal", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "clients.delete_data", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "specialists.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "reports.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "reports.sources", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "reports.margin", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ratings.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "exports.run", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "users.export", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "users.manage", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "applications.review", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "audit.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "settings.pricing", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "settings.notifications", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "settings.retention", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "settings.commission_global", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "settings.roles", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.payments", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.receipts", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.refunds", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.payouts", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.specialist_payouts", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "money.revenue_view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "inbox.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "chat.reply", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "announcements.post", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ai.copilot", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ai.intake_config", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ai.keys", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ai.kill_switch", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "ai.runs_view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "referrals.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "earnings.view", "scope": "all", "constraints": {}}, {"role": "owner", "capability": "data.delete", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.update", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.assign", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.quote", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.notes", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "tickets.attachments", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "clients.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "clients.reveal", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "specialists.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "reports.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "reports.sources", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "reports.margin", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "ratings.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "exports.run", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "users.manage", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "applications.review", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "audit.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "settings.pricing", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "settings.notifications", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.payments", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.receipts", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.refunds", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.payouts", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.specialist_payouts", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "money.revenue_view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "inbox.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "chat.reply", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "announcements.post", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "ai.copilot", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "ai.intake_config", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "ai.runs_view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "referrals.view", "scope": "all", "constraints": {}}, {"role": "admin", "capability": "earnings.view", "scope": "all", "constraints": {}}, {"role": "lane_lead_academic", "capability": "tickets.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "tickets.update", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "tickets.assign", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "tickets.quote", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "tickets.notes", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "tickets.attachments", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "clients.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "specialists.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "reports.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "ratings.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "inbox.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "chat.reply", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "announcements.post", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "ai.copilot", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "referrals.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_academic", "capability": "earnings.view", "scope": "lane", "constraints": {"lane": "academic"}}, {"role": "lane_lead_media", "capability": "tickets.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "tickets.update", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "tickets.assign", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "tickets.quote", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "tickets.notes", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "tickets.attachments", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "clients.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "specialists.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "reports.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "ratings.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "inbox.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "chat.reply", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "announcements.post", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "ai.copilot", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "referrals.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_media", "capability": "earnings.view", "scope": "lane", "constraints": {"lane": "media"}}, {"role": "lane_lead_technical", "capability": "tickets.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "tickets.update", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "tickets.assign", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "tickets.quote", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "tickets.notes", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "tickets.attachments", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "clients.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "specialists.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "reports.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "ratings.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "inbox.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "chat.reply", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "announcements.post", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "ai.copilot", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "referrals.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "lane_lead_technical", "capability": "earnings.view", "scope": "lane", "constraints": {"lane": "systems"}}, {"role": "finance", "capability": "money.payments", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "money.receipts", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "money.payouts", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "money.specialist_payouts", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "reports.view", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "money.revenue_view", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "ai.copilot", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "finance", "capability": "money.refunds", "scope": "all", "constraints": {"refundLimitGhs": 500}}, {"role": "support", "capability": "inbox.view", "scope": "all", "constraints": {}}, {"role": "support", "capability": "chat.reply", "scope": "all", "constraints": {}}, {"role": "support", "capability": "tickets.view", "scope": "all", "constraints": {}}, {"role": "support", "capability": "ai.copilot", "scope": "all", "constraints": {}}, {"role": "support", "capability": "ai.runs_view", "scope": "all", "constraints": {}}, {"role": "marketing", "capability": "reports.sources", "scope": "all", "constraints": {}}, {"role": "marketing", "capability": "reports.view", "scope": "all", "constraints": {}}, {"role": "marketing", "capability": "ai.copilot", "scope": "all", "constraints": {}}, {"role": "auditor", "capability": "audit.view", "scope": "all", "constraints": {}}, {"role": "auditor", "capability": "reports.view", "scope": "all", "constraints": {}}, {"role": "auditor", "capability": "ratings.view", "scope": "all", "constraints": {}}, {"role": "specialist", "capability": "tickets.view", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "tickets.update", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "tickets.notes", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "tickets.attachments", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "ai.copilot", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "referrals.view", "scope": "assigned", "constraints": {}}, {"role": "specialist", "capability": "earnings.view", "scope": "assigned", "constraints": {}}, {"role": "trainee_specialist", "capability": "tickets.view", "scope": "assigned", "constraints": {}}, {"role": "trainee_specialist", "capability": "tickets.update", "scope": "assigned", "constraints": {}}, {"role": "referrer", "capability": "referrals.view", "scope": "own", "constraints": {}}, {"role": "referrer", "capability": "earnings.view", "scope": "own", "constraints": {}}, {"role": "community_admin", "capability": "inbox.view", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "chat.reply", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "tickets.view", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "applications.review", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "announcements.post", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "ai.copilot", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "referrals.view", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "earnings.view", "scope": "all", "constraints": {}}, {"role": "community_admin", "capability": "specialists.view", "scope": "all", "constraints": {}}]}'::jsonb, 'Genesis seed from current code matrix (SQL 22)' where not exists (select 1 from public.policy_versions);

insert into public.schema_migrations (section) values ('22')
on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 23. Stage 2: earned promotions (rules as data, monthly snapshots with a
--     dispute window, promotion cases → probation → confirm/revert/demote).
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.promotion_rules (
  key varchar(60) primary key,
  value jsonb not null,
  label varchar(160),
  updated_at timestamptz not null default now(),
  updated_by integer references public.users(id) on delete set null
);
create table if not exists public.promotion_snapshots (
  id serial primary key,
  period_month date not null unique,
  metrics jsonb not null default '[]'::jsonb,
  status varchar(24) not null default 'dispute_window',
  snapshot_at timestamptz not null default now(),
  dispute_until timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.promotion_cases (
  id serial primary key,
  user_id integer not null references public.users(id) on delete cascade,
  target_role varchar(60) not null references public.roles(key) on delete restrict,
  source varchar(20) not null default 'manual',
  status varchar(24) not null default 'nominated',
  snapshot_id integer references public.promotion_snapshots(id) on delete set null,
  assignment_id integer references public.user_role_assignments(id) on delete set null,
  metrics jsonb,
  gates jsonb,
  reason text,
  nominated_by integer references public.users(id) on delete set null,
  decided_by integer references public.users(id) on delete set null,
  decided_at timestamptz,
  probation_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists promotion_cases_user_idx on public.promotion_cases(user_id, status);
create unique index if not exists promotion_cases_open_idx
  on public.promotion_cases(user_id, target_role)
  where status in ('nominated', 'eligible', 'probation', 'demotion_review');
alter table public.promotion_rules enable row level security;
alter table public.promotion_snapshots enable row level security;
alter table public.promotion_cases enable row level security;
grant select on public.promotion_rules, public.promotion_snapshots, public.promotion_cases to authenticated;
drop policy if exists promotion_rules_select_staff on public.promotion_rules;
create policy promotion_rules_select_staff on public.promotion_rules for select to authenticated using (public.is_staff());
drop policy if exists promotion_snapshots_select_staff on public.promotion_snapshots;
create policy promotion_snapshots_select_staff on public.promotion_snapshots for select to authenticated using (public.is_staff());
drop policy if exists promotion_cases_select_staff on public.promotion_cases;
create policy promotion_cases_select_staff on public.promotion_cases for select to authenticated using (public.is_staff());
insert into public.promotion_rules (key,label,value) values
  ('dispute_days','Dispute window after monthly snapshot (days)','3'::jsonb),
  ('probation_days','Probation length after approval (days)','30'::jsonb),
  ('eligible_limit','Top referrers eligible per month','5'::jsonb),
  ('min_paid_jobs','Minimum paid referrals in snapshot month','5'::jsonb),
  ('min_earned_ghs','Minimum commission earned in snapshot month (GHS)','500'::jsonb),
  ('min_avg_rating','Minimum average client rating (needs 3+ ratings)','4'::jsonb),
  ('max_integrity_flags_90d','Maximum integrity flags on referred tickets (90 days)','0'::jsonb),
  ('probation_max_complaints','Maximum complaints during probation','2'::jsonb),
  ('probation_max_integrity','Maximum integrity flags during probation','1'::jsonb),
  ('demote_below_paid_jobs','Paid referrals below this in a month → demotion review','2'::jsonb)
on conflict (key) do nothing;
insert into public.schema_migrations (section) values ('23')
on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 24. Deliverables flow: specialist uploads -> admin review -> client release.
--     Files live in object storage (R2 presigned, or a PRIVATE Supabase
--     bucket `deliverables`); Postgres keeps only a small record per file.
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.deliverable_files (
  id serial primary key,
  submission_id integer not null references public.submissions(id) on delete cascade,
  uploaded_by integer references public.users(id) on delete set null,
  kind varchar(12) not null default 'file',
  original_name varchar(255) not null default '',
  size_bytes bigint not null default 0,
  content_type varchar(120),
  storage_key text,
  external_url text,
  link_verified_at timestamptz,
  link_verified_by integer references public.users(id) on delete set null,
  checksum_sha256 varchar(64),
  checksum_note text,
  version_round integer not null default 1,
  status varchar(16) not null default 'draft',
  delete_after timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists deliverable_files_ticket_idx on public.deliverable_files(submission_id, status);
create index if not exists deliverable_files_delete_idx on public.deliverable_files(delete_after) where delete_after is not null;
create unique index if not exists deliverable_files_dedupe_idx
  on public.deliverable_files(submission_id, checksum_sha256)
  where checksum_sha256 is not null and status in ('draft','submitted','approved');
alter table public.deliverable_files enable row level security;
grant select on public.deliverable_files to authenticated;
drop policy if exists deliverable_files_select_staff on public.deliverable_files;
create policy deliverable_files_select_staff on public.deliverable_files for select to authenticated using (public.is_staff());
alter table public.submissions add column if not exists submitted_at timestamptz;
alter table public.submissions add column if not exists submitted_by integer references public.users(id) on delete set null;
alter table public.submissions add column if not exists reviewed_by integer references public.users(id) on delete set null;
alter table public.submissions add column if not exists reviewed_at timestamptz;
alter table public.submissions add column if not exists review_note text;
alter table public.submissions add column if not exists review_round integer not null default 1;
insert into storage.buckets (id, name, public) values ('deliverables', 'deliverables', false)
on conflict (id) do nothing;
insert into public.schema_migrations (section) values ('24')
on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 25. Stage W: remove WhatsApp + staff contact handles; chat is the only
--     contact channel. (Later stages C/P/N append their slices to §25.)
--     Deploy the Stage W code BEFORE running the column drops.
--     Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
update public.canned_replies
set body = regexp_replace(regexp_replace(body, 'https?://wa\.me/\S+', 'Live Chat', 'gi'), 'WhatsApp', 'Live Chat', 'g')
where body ~* 'whatsapp|wa\.me';
update public.chatbot_replies
set reply = regexp_replace(regexp_replace(reply, 'https?://wa\.me/\S+', 'Live Chat', 'gi'), 'WhatsApp', 'Live Chat', 'g'),
    question = regexp_replace(regexp_replace(question, 'https?://wa\.me/\S+', 'Live Chat', 'gi'), 'WhatsApp', 'Live Chat', 'g')
where reply ~* 'whatsapp|wa\.me' or question ~* 'whatsapp|wa\.me';
update public.announcements
set body = regexp_replace(regexp_replace(body, 'https?://wa\.me/\S+', 'Live Chat', 'gi'), 'WhatsApp', 'Live Chat', 'g'),
    title = regexp_replace(title, 'WhatsApp', 'Live Chat', 'g')
where body ~* 'whatsapp|wa\.me' or title ~* 'whatsapp';
alter table public.settings drop column if exists whatsapp_number;
alter table public.settings drop column if exists telegram_username;
alter table public.settings drop column if exists instagram_username;
alter table public.settings drop column if exists snapchat_username;
alter table public.settings drop column if exists contact_email;

-- ---------------------------------------------------------------------------
-- 25 (Stage C slice). Live chat as the only channel: contact-guard flags,
-- chat channel + ticket binding, owner-contact capability, chat sessions.
-- Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.chat_contact_flags (
  id serial primary key,
  message_id integer references public.messages(id) on delete set null,
  conversation_id integer references public.conversations(id) on delete set null,
  direction varchar(20) not null,
  kind varchar(20) not null,
  actor_id integer references public.users(id) on delete set null,
  masked_excerpt varchar(120),
  blocked boolean not null default false,
  reviewed_at timestamptz,
  reviewed_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists chat_contact_flags_actor_idx on public.chat_contact_flags(actor_id, created_at);
create index if not exists chat_contact_flags_conv_idx on public.chat_contact_flags(conversation_id, created_at);
alter table public.chat_contact_flags enable row level security;
grant select on public.chat_contact_flags to authenticated;
drop policy if exists chat_contact_flags_select_staff on public.chat_contact_flags;
create policy chat_contact_flags_select_staff on public.chat_contact_flags for select to authenticated using (public.is_staff());
create table if not exists public.chat_message_secrets (
  message_id integer primary key references public.messages(id) on delete cascade,
  raw_content text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_message_secrets enable row level security;
create table if not exists public.chat_sessions (
  token varchar(64) primary key,
  conversation_id integer not null references public.conversations(id) on delete cascade,
  ticket_ref varchar(20),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.chat_sessions enable row level security;
alter table public.conversations add column if not exists channel varchar(16) not null default 'client';
alter table public.conversations add column if not exists ticket_id varchar(20);
alter table public.conversations add column if not exists owner_thread_user_id integer references public.users(id) on delete cascade;
create index if not exists conversations_ticket_idx on public.conversations(ticket_id);
create unique index if not exists conversations_owner_thread_idx
  on public.conversations(owner_thread_user_id) where channel = 'owner';
alter table public.messages add column if not exists raw_content_present boolean not null default false;
insert into public.capabilities (key,label,description,risk,protected_flag) values
  ('owner.contact','Message the Owner directly','Open staff-to-Owner threads and see Owner presence.','high',false)
on conflict (key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values
  ('owner','owner.contact','all','{}'::jsonb),
  ('admin','owner.contact','all','{}'::jsonb)
on conflict (role_key,capability_key) do nothing;

-- ---------------------------------------------------------------------------
-- 25 (Stage P slice). Paystack payments: payment attempts + reconciliation.
-- Card/Mobile Money details are never stored. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.paystack_payments (
  id serial primary key,
  submission_id integer not null references public.submissions(id) on delete cascade,
  reference varchar(100) not null unique,
  authorization_url text,
  access_code varchar(120),
  amount_minor bigint not null,
  amount_ghs numeric(10,2) not null,
  expected_ghs numeric(10,2) not null,
  currency varchar(3) not null default 'GHS',
  status varchar(20) not null default 'pending',
  channel varchar(40),
  fees_ghs numeric(10,2),
  provider_transaction_id bigint,
  paid_at timestamptz,
  link_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists paystack_payments_ticket_idx on public.paystack_payments(submission_id, status);
alter table public.paystack_payments enable row level security;
grant select on public.paystack_payments to authenticated;
drop policy if exists paystack_payments_select_staff on public.paystack_payments;
create policy paystack_payments_select_staff on public.paystack_payments for select to authenticated using (public.is_staff());
alter table public.submissions add column if not exists paystack_reference varchar(100);

-- ---------------------------------------------------------------------------
-- 25 (Stage N slice). Smarter Nexa: trigram/FTS retrieval over the KB,
-- grouped unanswered questions with suggested answers, thumbs feedback.
-- Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm;
create index if not exists chatbot_replies_trgm_idx
  on public.chatbot_replies using gin ((question || ' ' || keywords || ' ' || reply) gin_trgm_ops);
create index if not exists chatbot_replies_fts_idx
  on public.chatbot_replies using gin (to_tsvector('english', question || ' ' || keywords || ' ' || reply));
alter table public.chatbot_misses add column if not exists normalized_key varchar(160) not null default '';
alter table public.chatbot_misses add column if not exists suggested_reply text;
alter table public.chatbot_misses add column if not exists status varchar(16) not null default 'pending';
update public.chatbot_misses set normalized_key = left(lower(regexp_replace(question, '[^a-z0-9 ]', ' ', 'g')), 160)
where normalized_key = '';
with grouped as (
  select normalized_key, min(id) as keep_id, sum(hits)::int as total_hits,
         max(last_at) as last_at, max(suggested_reply) as suggested_reply
  from public.chatbot_misses
  group by normalized_key
)
update public.chatbot_misses m
set hits = g.total_hits, last_at = g.last_at,
    suggested_reply = coalesce(m.suggested_reply, g.suggested_reply)
from grouped g
where m.id = g.keep_id;
with grouped as (
  select normalized_key, min(id) as keep_id
  from public.chatbot_misses
  group by normalized_key
)
delete from public.chatbot_misses m
using grouped g
where m.normalized_key = g.normalized_key and m.id <> g.keep_id;
create unique index if not exists chatbot_misses_key_idx on public.chatbot_misses(normalized_key);
create table if not exists public.chatbot_feedback (
  id serial primary key,
  question text,
  answer text,
  rating varchar(12) not null,
  confidence numeric(4,3),
  created_at timestamptz not null default now()
);
alter table public.chatbot_feedback enable row level security;
grant select on public.chatbot_feedback to authenticated;
drop policy if exists chatbot_feedback_select_staff on public.chatbot_feedback;
create policy chatbot_feedback_select_staff on public.chatbot_feedback for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 25 (Stage G slice). Growth funnel: first-party, privacy-light events.
-- Stores page path + campaign labels only (no IP, session id, or personal
-- data). Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create table if not exists public.growth_events (
  id serial primary key,
  event varchar(32) not null,
  path varchar(80) not null,
  source varchar(80),
  medium varchar(40),
  campaign varchar(120),
  content varchar(80),
  referrer_host varchar(80),
  created_at timestamptz not null default now()
);
create index if not exists growth_events_created_idx on public.growth_events(created_at desc);
create index if not exists growth_events_event_created_idx on public.growth_events(event, created_at desc);
create index if not exists growth_events_source_campaign_idx on public.growth_events(source, campaign);
alter table public.growth_events enable row level security;
grant select on public.growth_events to authenticated;
drop policy if exists growth_events_select_staff on public.growth_events;
create policy growth_events_select_staff on public.growth_events for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 26 (Group 1 slice). Double actions and payments: server idempotency
-- store (24h replay), one brief per submission key, one paid ledger row
-- per reference, one live pending Paystack reference per ticket, and one
-- issued receipt per payment. Idempotent — safe to re-run. The two
-- dedupe updates below run before the unique indexes so a deployment
-- with historical duplicates still applies cleanly.
-- ---------------------------------------------------------------------------
create table if not exists public.idempotency_keys (
  id serial primary key,
  actor_key varchar(128) not null,
  scope varchar(80) not null,
  idempotency_key varchar(80) not null,
  request_hash varchar(64) not null,
  status varchar(16) not null default 'in_progress',
  response_status integer,
  response_body jsonb,
  resource_type varchar(40),
  resource_id varchar(80),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint idempotency_keys_uniq unique (actor_key, scope, idempotency_key)
);
create index if not exists idempotency_keys_expires_idx on public.idempotency_keys(expires_at);
alter table public.idempotency_keys enable row level security;
revoke all on public.idempotency_keys from anon, authenticated;

alter table public.submissions add column if not exists idempotency_key varchar(80);

with ranked as (
  select id, row_number() over (partition by reference order by id) as rn
  from public.payments
  where status = 'paid' and reference is not null and trim(reference) <> ''
)
update public.payments p
set status = 'duplicate'
from ranked r
where p.id = r.id and r.rn > 1;

with ranked as (
  select id, row_number() over (partition by submission_id order by created_at desc, id desc) as rn
  from public.paystack_payments
  where status = 'pending'
)
update public.paystack_payments pp
set status = 'superseded', updated_at = now()
from ranked r
where pp.id = r.id and r.rn > 1;

create unique index if not exists submissions_idempotency_uniq
  on public.submissions(idempotency_key) where idempotency_key is not null;
create unique index if not exists payments_reference_uniq
  on public.payments(reference) where reference is not null and status = 'paid';
create unique index if not exists paystack_one_pending_uniq
  on public.paystack_payments(submission_id) where status = 'pending';

create table if not exists public.payment_receipts (
  id serial primary key,
  payment_id integer unique references public.payments(id) on delete cascade,
  submission_id integer not null references public.submissions(id) on delete cascade,
  reference varchar(120) not null unique,
  pdf_sha256 varchar(64),
  issued_by integer references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists payment_receipts_submission_idx on public.payment_receipts(submission_id);
alter table public.payment_receipts enable row level security;
grant select on public.payment_receipts to authenticated;
drop policy if exists payment_receipts_select_staff on public.payment_receipts;
create policy payment_receipts_select_staff on public.payment_receipts for select to authenticated using (public.is_staff());
insert into public.schema_migrations (section) values ('26') on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 27 (Group 2 slice). Identity and text: email normalisation + functional
-- unique index, account-deletion tombstone column.
-- IMPORTANT: run the two duplicate-report SELECTs first and resolve any
-- rows they return (merge onto the surviving auth_id) BEFORE the updates
-- and unique index below — the updates will fail on unresolved duplicates
-- by design. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
-- Report 1: user accounts whose emails collide after trim+lowercase.
select lower(trim(email)) as normalized_email, count(*) as accounts,
       string_agg(id::text || ':' || coalesce(auth_id, ''), ', ') as account_ids
from public.users
group by 1 having count(*) > 1;

-- Report 2: user rows that would have no auth identity to link by.
select id, email, role, status from public.users
where auth_id is null or trim(auth_id) = '';

update public.users
set email = lower(trim(email))
where email <> lower(trim(email));

update public.submissions
set client_contact = lower(trim(client_contact))
where client_contact like '%@%' and client_contact <> lower(trim(client_contact));

create unique index if not exists users_email_lower_uniq
  on public.users (lower(trim(email)));

alter table public.users add column if not exists anonymized_at timestamptz;
insert into public.schema_migrations (section) values ('27') on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 28 (Group 3 slice). Time zones: convert the timezone-naive core
-- timestamps to timestamptz, interpreting stored values as UTC wall-clock
-- (how the app has always written JS Dates). Guarded by information_schema
-- so it is a no-op once converted. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select * from (values
      ('submissions', 'created_at'), ('submissions', 'assigned_at'),
      ('submissions', 'paid_at'), ('submissions', 'client_signoff_at'),
      ('submissions', 'handoff_at'), ('submissions', 'qa_signed_off_at'),
      ('submissions', 'quote_sent_at'), ('submissions', 'due_at'),
      ('submissions', 'settlement_date'),
      ('users', 'created_at'), ('users', 'updated_at'), ('users', 'onboarded_at'),
      ('settings', 'updated_at')
    ) as t(table_name, column_name)
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = c.table_name
        and column_name = c.column_name and data_type = 'timestamp without time zone'
    ) then
      execute format('alter table public.%I alter column %I set data type timestamptz using %I at time zone ''UTC''',
                     c.table_name, c.column_name, c.column_name);
    end if;
  end loop;
end $$;
insert into public.schema_migrations (section) values ('28') on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 29 (Group 4 slice). Load indexes for the common public/admin queries:
-- normalised ticket lookup, ticket lists by status/deadline, and chat
-- history by conversation. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------
create index if not exists submissions_ticket_norm_idx
  on public.submissions (replace(upper(ticket_id), '-', ''));
create index if not exists submissions_status_created_idx
  on public.submissions (status, created_at desc);
create index if not exists submissions_due_idx on public.submissions (due_at);
create index if not exists submissions_source_created_idx
  on public.submissions (source, created_at desc);
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists conversations_status_updated_idx
  on public.conversations (status, updated_at desc);
create index if not exists paystack_payments_status_created_idx
  on public.paystack_payments (status, created_at desc);
insert into public.schema_migrations (section) values ('29') on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 30 (Stage S). Secrets move to env only, AI key slots, and close the
-- ticket-counter/default-privilege hole. Idempotent — safe to re-run.
-- ---------------------------------------------------------------------------

-- AI key health/usage. Key material never lands here: only a SHA-256
-- fingerprint, a position in the env list, and health counters.
create table if not exists public.ai_key_slots (
  provider text not null,
  fingerprint text not null,
  position integer not null default 0,
  enabled boolean not null default true,
  status text not null default 'unknown',
  cooldown_until timestamptz,
  used_today integer not null default 0,
  used_day date not null default current_date,
  last_used_at timestamptz,
  last_checked_at timestamptz,
  last_error_code text,
  updated_at timestamptz not null default now(),
  primary key (provider, fingerprint),
  constraint ai_key_slots_status_check check (status in ('healthy','rate_limited','invalid','exhausted_today','unknown'))
);
create index if not exists ai_key_slots_provider_position_idx
  on public.ai_key_slots (provider, position);
create index if not exists ai_key_slots_updated_idx
  on public.ai_key_slots (updated_at);
alter table public.ai_key_slots enable row level security;
revoke all on public.ai_key_slots from anon, authenticated;
grant select, insert, update, delete on public.ai_key_slots to postgres;

-- The encrypted AI/Paystack vault is gone. Keys live only in env vars.
drop table if exists public.agent_secrets;

-- Move Telegram + VAPID secrets out of the settings row (env only).
alter table public.settings drop column if exists telegram_bot_token;
alter table public.settings drop column if exists telegram_chat_id;
alter table public.settings drop column if exists vapid_public_key;
alter table public.settings drop column if exists vapid_private_key;

-- ticket_counters was never RLS-enabled but had blanket anon grants: anyone
-- with the anon key could bump ticket numbers. Server-side only now.
alter table public.ticket_counters enable row level security;
revoke all on public.ticket_counters from anon, authenticated;

-- Settings + people rows: read-only to staff; writes stay server-side.
revoke all on public.users, public.settings from anon, authenticated;
grant select on public.users, public.settings to authenticated;

-- Anon has no business reading/writing tickets directly.
revoke all on public.submissions from anon;

-- Stop auto-granting every future table/sequence to the browser roles. New
-- tables must opt in with an explicit grant + RLS policy.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

insert into public.schema_migrations (section) values ('30') on conflict (section) do nothing;

-- ---------------------------------------------------------------------------
-- 31 (Stage S/T). Retention indexes so the scheduled cleanup can delete old
-- rate-limit/log rows without full scans. Idempotent.
-- ---------------------------------------------------------------------------
create index if not exists auth_rate_limits_updated_idx on public.auth_rate_limits (updated_at);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at);
create index if not exists agent_runs_created_idx on public.agent_runs (created_at);
create index if not exists notifications_read_created_idx on public.notifications (read, created_at);
insert into public.schema_migrations (section) values ('31') on conflict (section) do nothing;
