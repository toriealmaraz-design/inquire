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
