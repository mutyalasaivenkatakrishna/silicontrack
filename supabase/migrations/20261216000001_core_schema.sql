-- =====================================================================
-- SiliconTrack – VLSI Engineering Issue Management System
-- Core schema: users, projects, IP/modules, tickets, history, comments,
-- attachments, notifications, audit logs, configuration tables.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'lead', 'dv_engineer', 'rtl_engineer', 'pd_engineer');

create type public.ticket_status as enum (
  'NEW', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'FIXED', 'VERIFIED', 'CLOSED',
  'REOPENED', 'REJECTED', 'DUPLICATE', 'ON_HOLD', 'NEEDS_INFO'
);

create type public.attachment_kind as enum (
  'waveform', 'sim_log', 'error_log', 'rtl_snippet', 'tb_snippet',
  'assertion_report', 'coverage_report', 'rtl_fix', 'other'
);

-- ---------------------------------------------------------------------
-- Access: company email allowlist + profiles
-- ---------------------------------------------------------------------
create table public.allowed_emails (
  email       text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.app_role not null default 'dv_engineer',
  full_name   text,
  team        text,
  active      boolean not null default true,
  invited_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.allowed_emails is 'Only these company emails may create an account. Managed from Admin Console.';

create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  email               text not null unique,
  full_name           text not null default '',
  handle              text not null unique,           -- used for @mentions
  role                public.app_role not null default 'dv_engineer',
  team                text,
  active              boolean not null default true,
  notification_prefs  jsonb not null default
    '{"assigned":true,"comment":true,"mention":true,"status":true,"reopened":true,"ready_for_verification":true,"overdue":true,"closed":true,"new_ticket":true,"email":true}'::jsonb,
  last_seen_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Configuration (admin-managed lookup tables)
-- ---------------------------------------------------------------------
create table public.severity_levels (
  code        text primary key,
  label       text not null,
  rank        int  not null,               -- 1 = most severe
  color       text not null default '#64748b',
  active      boolean not null default true
);

create table public.priority_levels (
  code        text primary key,
  label       text not null,
  rank        int  not null,
  color       text not null default '#64748b',
  active      boolean not null default true
);

create table public.bug_types (
  code        text primary key,
  label       text not null,
  sort_order  int not null default 100,
  active      boolean not null default true
);

create table public.bug_categories (
  code        text primary key,
  label       text not null,
  sort_order  int not null default 100,
  active      boolean not null default true
);

-- Configurable workflow: which roles may move a ticket from one status to another.
-- relation: who else (besides the roles) must be satisfied:
--   'any'       – any user with an allowed role
--   'assignee'  – user must be the ticket assignee
--   'reporter'  – user must be the ticket reporter
--   'party'     – reporter or assignee
create table public.workflow_transitions (
  id               bigint generated always as identity primary key,
  from_status      public.ticket_status not null,
  to_status        public.ticket_status not null,
  allowed_roles    public.app_role[] not null,
  relation         text not null default 'any' check (relation in ('any','assignee','reporter','party')),
  requires_comment boolean not null default false,
  unique (from_status, to_status)
);

create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Projects → IPs → Modules
-- ---------------------------------------------------------------------
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[A-Z0-9_-]{2,16}$'),
  name         text not null,
  description  text,
  lead_id      uuid references public.profiles(id),
  status       text not null default 'active' check (status in ('active','on_hold','archived')),
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.project_members (
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  added_by    uuid references public.profiles(id),
  added_at    timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.ips (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  name         text not null,
  description  text,
  owner_id     uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  unique (project_id, name)
);

create table public.modules (
  id           uuid primary key default gen_random_uuid(),
  ip_id        uuid not null references public.ips(id) on delete cascade,
  name         text not null,
  description  text,
  owner_id     uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  unique (ip_id, name)
);

-- ---------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------
create sequence public.ticket_number_seq;

create table public.tickets (
  id                 uuid primary key default gen_random_uuid(),
  number             int not null unique default nextval('public.ticket_number_seq'),
  key                text generated always as (
                       'BUG-' || case when number < 10000 then lpad(number::text, 4, '0') else number::text end
                     ) stored unique,
  title              text not null check (char_length(title) between 5 and 200),
  project_id         uuid not null references public.projects(id),
  ip_id              uuid references public.ips(id),
  module_id          uuid references public.modules(id),
  submodule          text,
  rtl_revision       text,                 -- design version / RTL revision where bug was found
  fixed_in_revision  text,                 -- RTL revision that contains the fix
  reporter_id        uuid not null references public.profiles(id),
  assignee_id        uuid references public.profiles(id),
  category           text references public.bug_categories(code),
  severity           text not null references public.severity_levels(code),
  severity_rank      int,                  -- denormalised for sorting (set by trigger)
  priority           text not null references public.priority_levels(code),
  bug_type           text not null references public.bug_types(code),
  status             public.ticket_status not null default 'OPEN',
  -- technical details
  description        text not null,
  steps_to_reproduce text,
  test_case          text,
  test_seed          text,
  sim_environment    text,
  eda_tool           text,                 -- simulator / EDA tool + version
  assertion_id       text,
  regression_status  text check (regression_status in ('not_run','running','passing','failing','partial')),
  expected_result    text,
  actual_result      text,
  root_cause         text,
  suggested_fix      text,
  notes              text,
  resolution         text,
  duplicate_of       uuid references public.tickets(id),
  due_date           date,
  -- lifecycle timestamps
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  assigned_at        timestamptz,
  fixed_at           timestamptz,
  verified_at        timestamptz,
  closed_at          timestamptz,
  reopen_count       int not null default 0,
  overdue_notified_at timestamptz,
  fts                tsvector generated always as (
                       setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                       setweight(to_tsvector('english', coalesce(test_case, '') || ' ' || coalesce(assertion_id, '')), 'B') ||
                       setweight(to_tsvector('english', coalesce(description, '') || ' ' || coalesce(actual_result, '')), 'C')
                     ) stored
);

create index tickets_project_idx  on public.tickets (project_id);
create index tickets_ip_idx       on public.tickets (ip_id);
create index tickets_status_idx   on public.tickets (status);
create index tickets_assignee_idx on public.tickets (assignee_id);
create index tickets_reporter_idx on public.tickets (reporter_id);
create index tickets_updated_idx  on public.tickets (updated_at desc);
create index tickets_fts_idx      on public.tickets using gin (fts);

create table public.ticket_assignments (
  id           bigint generated always as identity primary key,
  ticket_id    uuid not null references public.tickets(id) on delete cascade,
  from_user_id uuid references public.profiles(id),
  to_user_id   uuid references public.profiles(id),
  assigned_by  uuid references public.profiles(id),
  note         text,
  created_at   timestamptz not null default now()
);
create index on public.ticket_assignments (ticket_id, created_at);

create table public.ticket_status_history (
  id           bigint generated always as identity primary key,
  ticket_id    uuid not null references public.tickets(id) on delete cascade,
  from_status  public.ticket_status,
  to_status    public.ticket_status not null,
  changed_by   uuid references public.profiles(id),
  comment      text,
  created_at   timestamptz not null default now()
);
create index on public.ticket_status_history (ticket_id, created_at);

-- Field-level change log (title, severity, priority, revision, root cause…)
create table public.ticket_field_changes (
  id           bigint generated always as identity primary key,
  ticket_id    uuid not null references public.tickets(id) on delete cascade,
  field        text not null,
  old_value    text,
  new_value    text,
  changed_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index on public.ticket_field_changes (ticket_id, created_at);

create table public.ticket_comments (
  id            uuid primary key default gen_random_uuid(),
  ticket_id     uuid not null references public.tickets(id) on delete cascade,
  parent_id     uuid references public.ticket_comments(id),
  author_id     uuid not null references public.profiles(id),
  body          text not null check (char_length(body) between 1 and 20000),
  is_important  boolean not null default false,
  kind          text not null default 'comment' check (kind in ('comment','debug_update','verification','rtl_change','question')),
  created_at    timestamptz not null default now()
);
create index on public.ticket_comments (ticket_id, created_at);

create table public.ticket_attachments (
  id            uuid primary key default gen_random_uuid(),
  ticket_id     uuid not null references public.tickets(id) on delete cascade,
  comment_id    uuid references public.ticket_comments(id),
  uploaded_by   uuid not null references public.profiles(id),
  kind          public.attachment_kind not null default 'other',
  file_name     text not null,
  storage_path  text not null unique,
  size_bytes    bigint not null check (size_bytes > 0),
  mime_type     text,
  created_at    timestamptz not null default now()
);
create index on public.ticket_attachments (ticket_id);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  actor_id    uuid references public.profiles(id),
  ticket_id   uuid references public.tickets(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  read_at     timestamptz,
  emailed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id),
  actor_email text,
  action      text not null,
  entity      text not null,
  entity_id   text,
  details     jsonb,
  created_at  timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
create index on public.audit_logs (entity, entity_id);
