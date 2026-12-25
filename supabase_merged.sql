-- ============================================================
-- MERGED SQL: §21 + §22 + §23 (idempotent, safe to re-run)
-- Generated from supabase_setup.sql sections 21-23 with grouped
-- alters and bulk seed inserts. Run top-to-bottom ONCE in the
-- Supabase SQL Editor.
-- ============================================================
-- §21 Stage 0 self-heal (compact grouped alters)
create table if not exists public.schema_migrations (
  section varchar(10) primary key,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;
alter table public.submissions
  add column if not exists ticket_id varchar(20), add column if not exists category varchar(50),
  add column if not exists service_type varchar(100), add column if not exists title varchar(120),
  add column if not exists scope varchar(50), add column if not exists urgency varchar(50),
  add column if not exists client_contact varchar(50), add column if not exists brief_details text,
  add column if not exists file_urls text, add column if not exists status varchar(30),
  add column if not exists assigned_to integer, add column if not exists referred_by integer,
  add column if not exists price_ghs numeric(10,2), add column if not exists commission_ghs numeric(10,2),
  add column if not exists referral_commission_ghs numeric(10,2), add column if not exists upline_agent_id integer,
  add column if not exists revision_count integer, add column if not exists client_signoff_at timestamp,
  add column if not exists commission_status varchar(20), add column if not exists override_ghs numeric(10,2),
  add column if not exists assigned_at timestamp, add column if not exists paid_at timestamp,
  add column if not exists handoff_note text, add column if not exists handoff_at timestamp,
  add column if not exists qa_checklist jsonb, add column if not exists qa_signed_off_at timestamp,
  add column if not exists specialist_fee_ghs numeric(10,2), add column if not exists quote_net_margin_ghs numeric(10,2),
  add column if not exists payout_reference varchar(120), add column if not exists settlement_date timestamp,
  add column if not exists due_at timestamp, add column if not exists quote_lane varchar(100),
  add column if not exists quote_hours numeric(6,2), add column if not exists quote_pages numeric(6,2),
  add column if not exists quote_deadline varchar(80), add column if not exists quote_breakdown jsonb,
  add column if not exists quote_sent_at timestamp, add column if not exists payment_method varchar(40),
  add column if not exists source varchar(80), add column if not exists campaign varchar(120),
  add column if not exists integrity_flag boolean not null default false, add column if not exists integrity_reason text,
  add column if not exists integrity_reviewed_at timestamptz, add column if not exists integrity_reviewed_by integer,
  add column if not exists refund_status varchar(20), add column if not exists refund_amount_ghs numeric(10,2),
  add column if not exists refund_reason text, add column if not exists refunded_at timestamptz,
  add column if not exists refunded_by integer, add column if not exists consent_at timestamptz,
  add column if not exists consent_version varchar(20), add column if not exists self_referral_flag boolean not null default false,
  add column if not exists self_referral_reason text, add column if not exists created_at timestamp;
alter table public.users
  add column if not exists auth_id varchar(255), add column if not exists email varchar(255),
  add column if not exists name varchar(255), add column if not exists avatar text,
  add column if not exists role varchar(50), add column if not exists status varchar(20),
  add column if not exists field varchar(30), add column if not exists referral_code varchar(20),
  add column if not exists parent_agent_id integer, add column if not exists profile jsonb,
  add column if not exists onboarded_at timestamp, add column if not exists signup_notified boolean not null default false,
  add column if not exists referrer_status varchar(20), add column if not exists worker_status varchar(20),
  add column if not exists worker_profile jsonb, add column if not exists referrer_profile jsonb,
  add column if not exists commission_rate_percent numeric(5,2), add column if not exists specialist_rate_percent numeric(5,2),
  add column if not exists application_note text, add column if not exists created_at timestamp,
  add column if not exists updated_at timestamp, add column if not exists nominated_at timestamptz,
  add column if not exists nominated_by integer references public.users(id) on delete set null, add column if not exists nomination_reason text;
alter table public.settings
  add column if not exists whatsapp_number varchar(20), add column if not exists telegram_username varchar(50),
  add column if not exists instagram_username varchar(50), add column if not exists snapchat_username varchar(50),
  add column if not exists contact_email varchar(120), add column if not exists telegram_bot_token text,
  add column if not exists telegram_chat_id varchar(50), add column if not exists file_retention_days integer,
  add column if not exists chat_greeting text, add column if not exists chat_away_message text,
  add column if not exists visit_alert_at timestamptz, add column if not exists auto_reply_enabled boolean not null default false,
  add column if not exists commission_percent numeric(5,2), add column if not exists vapid_public_key text,
  add column if not exists vapid_private_key text, add column if not exists logo_url text,
  add column if not exists favicon_url text, add column if not exists operations_config jsonb,
  add column if not exists agent_config jsonb, add column if not exists pricing_config jsonb,
  add column if not exists notification_config jsonb, add column if not exists updated_at timestamp;
insert into public.schema_migrations (section) values
  ('12'), ('13'), ('14'), ('15'), ('16'), ('17'), ('18'), ('19'), ('20'), ('21'), ('22'), ('23')
on conflict (section) do nothing;

-- §22 Role architecture core: tables + RLS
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

-- §22 seed: capabilities (41)
insert into public.capabilities (key,label,description,risk,protected_flag) values ('tickets.view','View tickets','See ticket lists and details within scope.','low',false), ('tickets.update','Update tickets','Change status, deadlines and handoff fields.','medium',false), ('tickets.assign','Assign tickets','Assign or reassign tickets to people.','high',false), ('tickets.quote','Build quotes','Create or change ticket quotes and prices.','high',false), ('tickets.notes','Internal notes','Write internal-only notes on tickets.','low',false), ('tickets.attachments','Manage attachments','Add or remove ticket attachments.','low',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('clients.view','View clients','See client list and ticket history (coded).','medium',false), ('clients.reveal','Reveal contact details','See full client contact details (logged).','high',false), ('clients.delete_data','Delete client data','Erase a client''s personal details and brief text.','critical',true), ('specialists.view','View specialists','See specialist workload and performance.','low',false), ('reports.view','View reports','Revenue, pipeline and headline KPIs.','medium',false), ('reports.sources','Source attribution reports','Briefs and revenue by source/campaign.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('reports.margin','Margin reports','Per-ticket, lane and specialist margin.','medium',false), ('ratings.view','View ratings','Client satisfaction averages and comments.','low',false), ('exports.run','Run exports','Download CSV/JSON exports of business data.','high',false), ('users.export','Export user accounts','Download the staff accounts export.','critical',true), ('users.manage','Manage users','Create, approve and edit user accounts.','high',false), ('applications.review','Review applications','Approve, reject or ask applicants for more information.','high',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('audit.view','View audit log','Read the security audit trail.','medium',false), ('settings.pricing','Pricing settings','Lane rates, level/deadline multipliers, citation fee.','high',false), ('settings.notifications','Notification settings','Alert toggles, recipients and webhooks.','medium',false), ('settings.retention','Retention settings','How long closed-ticket personal data is kept.','critical',true), ('settings.commission_global','Global commission rate','The default commission percentage for everyone.','critical',true), ('settings.roles','Roles and policies','Edit roles, capabilities and promotion rules.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('money.payments','Record payments','Record client payments on tickets.','high',false), ('money.receipts','Download receipts','Issue PDF receipts for paid tickets.','medium',false), ('money.refunds','Refunds and disputes','Mark tickets refunded/disputed within limits.','high',false), ('money.payouts','Agent commission payouts','MoMo payout batch for agent commissions.','high',false), ('money.specialist_payouts','Specialist fee payouts','Settle specialist fees.','high',false), ('money.revenue_view','Revenue figures','See revenue totals in reports and copilot.','medium',false) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('inbox.view','View inboxes','Feedback queue and live chat oversight.','medium',false), ('chat.reply','Reply in live chat','Send client-facing chat replies (staff surfaces).','medium',false), ('announcements.post','Post announcements','Publish announcements to staff/agents.','medium',false), ('ai.copilot','Use the copilot','Ask the read-only admin copilot questions.','low',false), ('ai.intake_config','AI intake configuration','Change intake agent prompt behaviour settings.','high',false), ('ai.keys','AI API keys','Add, rotate or remove provider API keys.','critical',true) on conflict (key) do nothing;
insert into public.capabilities (key,label,description,risk,protected_flag) values ('ai.kill_switch','AI kill switch','Pause or resume all AI agents.','critical',true), ('ai.runs_view','View agent runs','Agent run log, usage and cost.','low',false), ('referrals.view','View own referrals','Own link clicks, briefs and paid jobs.','low',false), ('earnings.view','View own earnings','Own commission and payout history.','low',false), ('data.delete','Permanent data deletion','Permanently delete records.','critical',true) on conflict (key) do nothing;
-- §22 seed: roles (13)
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('owner','Owner','staff',100,true,'Full control of the platform, including critical capabilities.',true,'Overview','["kpis", "alerts", "digest"]'::jsonb), ('admin','Admin','staff',80,true,'Everything except critical capabilities.',true,'Overview','["kpis", "alerts", "digest"]'::jsonb), ('lane_lead_academic','Lane Lead — Academic','staff',60,true,'Admin within the Academic lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb), ('lane_lead_media','Lane Lead — Media','staff',60,true,'Admin within the Media lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('lane_lead_technical','Lane Lead — Technical','staff',60,true,'Admin within the Technical lane. No margin data; quote drafts need approval.',true,'Tickets','["tickets", "alerts"]'::jsonb), ('finance','Finance','staff',40,false,'Payments, refunds within limits, payouts, receipts and revenue reports. No brief text or client contact.',false,'Reports','["revenue", "payouts"]'::jsonb), ('support','Support','staff',30,false,'Chats, ticket status views, canned replies and FAQ gaps. No money, no exports.',false,'Inboxes','["inboxes"]'::jsonb), ('marketing','Marketing','staff',30,false,'Sources, attribution and anonymised stats. No client data.',false,'Reports','["sources"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('auditor','Auditor','staff',30,false,'Read-only audit log and reports. Always time-boxed.',false,'Audit log','["audit"]'::jsonb), ('specialist','Specialist','work',50,true,'Assigned tickets only, with a limited fee view.',true,'My tickets','["tickets", "digest"]'::jsonb), ('trainee_specialist','Trainee specialist','work',20,false,'Assigned simple tickets under review. Template role.',false,'My tickets','["tickets"]'::jsonb), ('referrer','Referrer','community',40,true,'Own referral link, clicks, briefs, earnings and share kit.',true,'Overview','["referrals", "earnings"]'::jsonb) on conflict (key) do nothing;
insert into public.roles (key,label,track,rank,system_flag,description,active_flag,default_landing,home_cards) values ('community_admin','Community Admin','community',70,true,'Earned role: helps run the referral community. No client contact, money, exports, pricing or settings.',false,'Overview','["referrals", "leaderboard"]'::jsonb) on conflict (key) do nothing;
-- §22 seed: role_capabilities grants (161)
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','tickets.view','all','{}'::jsonb), ('owner','tickets.update','all','{}'::jsonb), ('owner','tickets.assign','all','{}'::jsonb), ('owner','tickets.quote','all','{}'::jsonb), ('owner','tickets.notes','all','{}'::jsonb), ('owner','tickets.attachments','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','clients.view','all','{}'::jsonb), ('owner','clients.reveal','all','{}'::jsonb), ('owner','clients.delete_data','all','{}'::jsonb), ('owner','specialists.view','all','{}'::jsonb), ('owner','reports.view','all','{}'::jsonb), ('owner','reports.sources','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','reports.margin','all','{}'::jsonb), ('owner','ratings.view','all','{}'::jsonb), ('owner','exports.run','all','{}'::jsonb), ('owner','users.export','all','{}'::jsonb), ('owner','users.manage','all','{}'::jsonb), ('owner','applications.review','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','audit.view','all','{}'::jsonb), ('owner','settings.pricing','all','{}'::jsonb), ('owner','settings.notifications','all','{}'::jsonb), ('owner','settings.retention','all','{}'::jsonb), ('owner','settings.commission_global','all','{}'::jsonb), ('owner','settings.roles','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','money.payments','all','{}'::jsonb), ('owner','money.receipts','all','{}'::jsonb), ('owner','money.refunds','all','{}'::jsonb), ('owner','money.payouts','all','{}'::jsonb), ('owner','money.specialist_payouts','all','{}'::jsonb), ('owner','money.revenue_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','inbox.view','all','{}'::jsonb), ('owner','chat.reply','all','{}'::jsonb), ('owner','announcements.post','all','{}'::jsonb), ('owner','ai.copilot','all','{}'::jsonb), ('owner','ai.intake_config','all','{}'::jsonb), ('owner','ai.keys','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('owner','ai.kill_switch','all','{}'::jsonb), ('owner','ai.runs_view','all','{}'::jsonb), ('owner','referrals.view','all','{}'::jsonb), ('owner','earnings.view','all','{}'::jsonb), ('owner','data.delete','all','{}'::jsonb), ('admin','tickets.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','tickets.update','all','{}'::jsonb), ('admin','tickets.assign','all','{}'::jsonb), ('admin','tickets.quote','all','{}'::jsonb), ('admin','tickets.notes','all','{}'::jsonb), ('admin','tickets.attachments','all','{}'::jsonb), ('admin','clients.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','clients.reveal','all','{}'::jsonb), ('admin','specialists.view','all','{}'::jsonb), ('admin','reports.view','all','{}'::jsonb), ('admin','reports.sources','all','{}'::jsonb), ('admin','reports.margin','all','{}'::jsonb), ('admin','ratings.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','exports.run','all','{}'::jsonb), ('admin','users.manage','all','{}'::jsonb), ('admin','applications.review','all','{}'::jsonb), ('admin','audit.view','all','{}'::jsonb), ('admin','settings.pricing','all','{}'::jsonb), ('admin','settings.notifications','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','money.payments','all','{}'::jsonb), ('admin','money.receipts','all','{}'::jsonb), ('admin','money.refunds','all','{}'::jsonb), ('admin','money.payouts','all','{}'::jsonb), ('admin','money.specialist_payouts','all','{}'::jsonb), ('admin','money.revenue_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','inbox.view','all','{}'::jsonb), ('admin','chat.reply','all','{}'::jsonb), ('admin','announcements.post','all','{}'::jsonb), ('admin','ai.copilot','all','{}'::jsonb), ('admin','ai.intake_config','all','{}'::jsonb), ('admin','ai.runs_view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('admin','referrals.view','all','{}'::jsonb), ('admin','earnings.view','all','{}'::jsonb), ('lane_lead_academic','tickets.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','tickets.update','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','tickets.assign','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','tickets.quote','lane','{"lane":"academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','tickets.notes','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','tickets.attachments','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','clients.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','specialists.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','reports.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','ratings.view','lane','{"lane":"academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_academic','inbox.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','chat.reply','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','announcements.post','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','ai.copilot','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','referrals.view','lane','{"lane":"academic"}'::jsonb), ('lane_lead_academic','earnings.view','lane','{"lane":"academic"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','tickets.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','tickets.update','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','tickets.assign','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','tickets.quote','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','tickets.notes','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','tickets.attachments','lane','{"lane":"media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','clients.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','specialists.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','reports.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','ratings.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','inbox.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','chat.reply','lane','{"lane":"media"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_media','announcements.post','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','ai.copilot','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','referrals.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_media','earnings.view','lane','{"lane":"media"}'::jsonb), ('lane_lead_technical','tickets.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','tickets.update','lane','{"lane":"systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','tickets.assign','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','tickets.quote','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','tickets.notes','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','tickets.attachments','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','clients.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','specialists.view','lane','{"lane":"systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','reports.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','ratings.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','inbox.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','chat.reply','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','announcements.post','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','ai.copilot','lane','{"lane":"systems"}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('lane_lead_technical','referrals.view','lane','{"lane":"systems"}'::jsonb), ('lane_lead_technical','earnings.view','lane','{"lane":"systems"}'::jsonb), ('finance','money.payments','all','{"refundLimitGhs":500}'::jsonb), ('finance','money.receipts','all','{"refundLimitGhs":500}'::jsonb), ('finance','money.payouts','all','{"refundLimitGhs":500}'::jsonb), ('finance','money.specialist_payouts','all','{"refundLimitGhs":500}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('finance','reports.view','all','{"refundLimitGhs":500}'::jsonb), ('finance','money.revenue_view','all','{"refundLimitGhs":500}'::jsonb), ('finance','ai.copilot','all','{"refundLimitGhs":500}'::jsonb), ('finance','money.refunds','all','{"refundLimitGhs":500}'::jsonb), ('support','inbox.view','all','{}'::jsonb), ('support','chat.reply','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('support','tickets.view','all','{}'::jsonb), ('support','ai.copilot','all','{}'::jsonb), ('support','ai.runs_view','all','{}'::jsonb), ('marketing','reports.sources','all','{}'::jsonb), ('marketing','reports.view','all','{}'::jsonb), ('marketing','ai.copilot','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('auditor','audit.view','all','{}'::jsonb), ('auditor','reports.view','all','{}'::jsonb), ('auditor','ratings.view','all','{}'::jsonb), ('specialist','tickets.view','assigned','{}'::jsonb), ('specialist','tickets.update','assigned','{}'::jsonb), ('specialist','tickets.notes','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('specialist','tickets.attachments','assigned','{}'::jsonb), ('specialist','ai.copilot','assigned','{}'::jsonb), ('specialist','referrals.view','assigned','{}'::jsonb), ('specialist','earnings.view','assigned','{}'::jsonb), ('trainee_specialist','tickets.view','assigned','{}'::jsonb), ('trainee_specialist','tickets.update','assigned','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('referrer','referrals.view','own','{}'::jsonb), ('referrer','earnings.view','own','{}'::jsonb), ('community_admin','inbox.view','all','{}'::jsonb), ('community_admin','chat.reply','all','{}'::jsonb), ('community_admin','tickets.view','all','{}'::jsonb), ('community_admin','applications.review','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
insert into public.role_capabilities (role_key,capability_key,scope,constraints) values ('community_admin','announcements.post','all','{}'::jsonb), ('community_admin','ai.copilot','all','{}'::jsonb), ('community_admin','referrals.view','all','{}'::jsonb), ('community_admin','earnings.view','all','{}'::jsonb), ('community_admin','specialists.view','all','{}'::jsonb) on conflict (role_key,capability_key) do nothing;
-- §22 backfill assignments from current roles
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
-- §22 genesis policy version (built from the seeded tables)
insert into public.policy_versions (snapshot, reason)
select jsonb_build_object(
  'roles', (select coalesce(jsonb_agg(jsonb_build_object('key',key,'label',label,'track',track,'rank',rank,'systemFlag',system_flag,'description',description,'activeFlag',active_flag,'defaultLanding',default_landing,'homeCards',home_cards)),'[]'::jsonb) from public.roles),
  'capabilities', (select coalesce(jsonb_agg(jsonb_build_object('key',key,'label',label,'description',description,'risk',risk,'protectedFlag',protected_flag)),'[]'::jsonb) from public.capabilities),
  'grants', (select coalesce(jsonb_agg(jsonb_build_object('roleKey',role_key,'capabilityKey',capability_key,'scope',scope,'constraints',constraints)),'[]'::jsonb) from public.role_capabilities)
), 'Genesis seed from current code matrix (SQL 22)'
where not exists (select 1 from public.policy_versions);

-- §23 Stage 2 earned promotions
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
