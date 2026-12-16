-- SiliconTrack: ALL migrations in one file. Paste into Supabase → SQL Editor → Run (fresh project only).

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
-- =====================================================================
-- SiliconTrack – helper functions, auth allowlist enforcement, triggers,
-- workflow RPCs, notifications, and row-level security.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.active
$$;

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active)
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create or replace function public.is_lead_or_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('admin', 'lead'), false)
$$;

create or replace function public.is_terminal_status(s public.ticket_status)
returns boolean
language sql immutable
as $$ select s in ('CLOSED', 'REJECTED', 'DUPLICATE') $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, details)
  values (auth.uid(), (select email::text from public.profiles where id = auth.uid()),
          p_action, p_entity, p_entity_id, p_details);
end $$;

-- Generic audit trigger for configuration tables
create or replace function public.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id text;
begin
  v_id := coalesce(
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'code',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'email',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'key');
  perform public.write_audit(lower(tg_op), tg_table_name, v_id,
    jsonb_build_object('old', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                       'new', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create or replace function public.notify_user(
  p_user uuid, p_actor uuid, p_ticket uuid, p_type text, p_title text, p_body text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_prefs jsonb;
begin
  if p_user is null or p_user = p_actor then return; end if;
  select notification_prefs into v_prefs from public.profiles where id = p_user and active;
  if not found then return; end if;
  if coalesce((v_prefs ->> p_type)::boolean, true) = false then return; end if;
  insert into public.notifications (user_id, actor_id, ticket_id, type, title, body)
  values (p_user, p_actor, p_ticket, p_type, p_title, left(p_body, 500));
end $$;

-- ---------------------------------------------------------------------
-- Auth: only allowlisted company emails may create / keep an account
-- ---------------------------------------------------------------------
create or replace function public.enforce_email_allowlist()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email then
    return new;
  end if;
  if not exists (select 1 from public.allowed_emails a where a.email = lower(new.email) and a.active) then
    raise exception 'This email is not authorised for SiliconTrack. Ask your administrator to add it.'
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger enforce_email_allowlist_insert
  before insert on auth.users
  for each row execute function public.enforce_email_allowlist();

create trigger enforce_email_allowlist_update
  before update of email on auth.users
  for each row execute function public.enforce_email_allowlist();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  a public.allowed_emails;
  v_handle text;
  v_base text;
  n int := 1;
begin
  select * into a from public.allowed_emails where email = lower(new.email);
  v_base := regexp_replace(lower(split_part(new.email, '@', 1)), '[^a-z0-9._-]', '', 'g');
  if v_base = '' then v_base := 'user'; end if;
  v_handle := v_base;
  while exists (select 1 from public.profiles where handle = v_handle) loop
    n := n + 1;
    v_handle := v_base || n::text;
  end loop;

  insert into public.profiles (id, email, full_name, handle, role, team, active)
  values (new.id, lower(new.email), coalesce(nullif(a.full_name, ''), nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
          v_handle, coalesce(a.role, 'dv_engineer'), a.team, coalesce(a.active, true))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Allowlist is the source of truth for role / active / team → sync to profiles.
create or replace function public.sync_allowlist_to_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();
  -- keep at least one active admin
  if (tg_op = 'UPDATE' and old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active))
     or (tg_op = 'DELETE' and old.role = 'admin' and old.active) then
    if (select count(*) from public.allowed_emails where role = 'admin' and active and email <> old.email) = 0 then
      raise exception 'At least one active administrator is required.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    update public.profiles set active = false, updated_at = now() where email = old.email;
    return old;
  end if;

  update public.profiles
     set role = new.role,
         active = new.active,
         team = coalesce(new.team, team),
         full_name = coalesce(nullif(new.full_name, ''), full_name),
         updated_at = now()
   where email = new.email;
  return new;
end $$;

create trigger sync_allowlist_to_profile
  before insert or update or delete on public.allowed_emails
  for each row execute function public.sync_allowlist_to_profile();

-- If a deactivated user is still signed in, sign them out by revoking refresh tokens.
create or replace function public.revoke_sessions_on_deactivate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.active and not new.active then
    begin
      delete from auth.sessions where user_id = new.id;
    exception when others then
      null; -- access is still blocked by RLS (is_active_user)
    end;
  end if;
  return new;
end $$;

create trigger revoke_sessions_on_deactivate
  after update of active on public.profiles
  for each row execute function public.revoke_sessions_on_deactivate();

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Tickets: insert / update triggers
-- ---------------------------------------------------------------------
create or replace function public.tickets_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.reporter_id := auth.uid();
  end if;
  new.created_at := now();
  new.updated_at := now();
  new.reopen_count := 0;
  new.severity_rank := (select rank from public.severity_levels where code = new.severity);
  new.fixed_at := null; new.verified_at := null; new.closed_at := null;

  if new.ip_id is not null and not exists (select 1 from public.ips where id = new.ip_id and project_id = new.project_id) then
    raise exception 'Selected IP does not belong to the selected project';
  end if;
  if new.module_id is not null and not exists (select 1 from public.modules where id = new.module_id and ip_id = new.ip_id) then
    raise exception 'Selected module does not belong to the selected IP';
  end if;
  if new.assignee_id is not null then
    if not exists (select 1 from public.profiles where id = new.assignee_id and active) then
      raise exception 'Assignee is not an active user';
    end if;
    new.status := 'ASSIGNED';
    new.assigned_at := now();
  else
    new.status := 'OPEN';
  end if;
  return new;
end $$;

create trigger tickets_before_insert
  before insert on public.tickets
  for each row execute function public.tickets_before_insert();

create or replace function public.tickets_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_lead uuid;
  v_ip_owner uuid;
  v_title text := new.key || ': ' || new.title;
begin
  insert into public.ticket_status_history (ticket_id, from_status, to_status, changed_by, comment)
  values (new.id, null, new.status, new.reporter_id, 'Bug raised');

  if new.assignee_id is not null then
    insert into public.ticket_assignments (ticket_id, from_user_id, to_user_id, assigned_by, note)
    values (new.id, null, new.assignee_id, new.reporter_id, 'Assigned at creation');
    perform public.notify_user(new.assignee_id, new.reporter_id, new.id, 'assigned',
      'New bug assigned to you: ' || v_title, new.severity || ' / ' || new.priority);
  end if;

  select lead_id into v_lead from public.projects where id = new.project_id;
  if v_lead is distinct from new.assignee_id then
    perform public.notify_user(v_lead, new.reporter_id, new.id, 'new_ticket',
      'New bug raised in your project: ' || v_title, new.severity || ' / ' || new.priority);
  end if;
  select owner_id into v_ip_owner from public.ips where id = new.ip_id;
  if v_ip_owner is distinct from new.assignee_id and v_ip_owner is distinct from v_lead then
    perform public.notify_user(v_ip_owner, new.reporter_id, new.id, 'new_ticket',
      'New bug raised on your IP: ' || v_title, new.severity || ' / ' || new.priority);
  end if;

  perform public.write_audit('create', 'ticket', new.key,
    jsonb_build_object('title', new.title, 'severity', new.severity, 'priority', new.priority));
  return new;
end $$;

create trigger tickets_after_insert
  after insert on public.tickets
  for each row execute function public.tickets_after_insert();

create or replace function public.tickets_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- identity fields can never change
  new.id := old.id; new.number := old.number; new.reporter_id := old.reporter_id; new.created_at := old.created_at;
  new.updated_at := now();
  new.severity_rank := (select rank from public.severity_levels where code = new.severity);
  if new.ip_id is not null and new.ip_id is distinct from old.ip_id
     and not exists (select 1 from public.ips where id = new.ip_id and project_id = new.project_id) then
    raise exception 'Selected IP does not belong to the selected project';
  end if;
  if new.module_id is not null and new.module_id is distinct from old.module_id
     and not exists (select 1 from public.modules where id = new.module_id and ip_id = new.ip_id) then
    raise exception 'Selected module does not belong to the selected IP';
  end if;
  return new;
end $$;

create trigger tickets_before_update
  before update on public.tickets
  for each row execute function public.tickets_before_update();

-- Field-level change log for traceability
create or replace function public.tickets_after_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  f text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  v_actor uuid := auth.uid();
begin
  foreach f in array array['title','project_id','ip_id','module_id','submodule','rtl_revision','fixed_in_revision',
                           'category','severity','priority','bug_type','description','steps_to_reproduce','test_case',
                           'test_seed','sim_environment','eda_tool','assertion_id','regression_status','expected_result',
                           'actual_result','root_cause','suggested_fix','notes','resolution','due_date']
  loop
    if (o -> f) is distinct from (n -> f) then
      insert into public.ticket_field_changes (ticket_id, field, old_value, new_value, changed_by)
      values (new.id, f, left(o ->> f, 2000), left(n ->> f, 2000), v_actor);
    end if;
  end loop;
  return new;
end $$;

create trigger tickets_after_update
  after update on public.tickets
  for each row execute function public.tickets_after_update();

-- ---------------------------------------------------------------------
-- Workflow RPC: change status (validates configurable transitions)
-- ---------------------------------------------------------------------
create or replace function public.change_ticket_status(
  p_ticket_id uuid,
  p_to public.ticket_status,
  p_comment text default null,
  p_fixed_in_revision text default null,
  p_resolution text default null,
  p_duplicate_of text default null)
returns public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets;
  r public.workflow_transitions;
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_app_role();
  v_dup uuid;
  v_title text;
  v_type text;
  v_label text;
  v_from public.ticket_status;
begin
  if v_role is null then raise exception 'Not authorised' using errcode = '42501'; end if;
  select * into t from public.tickets where id = p_ticket_id for update;
  if not found then raise exception 'Ticket not found'; end if;
  if t.status = p_to then raise exception 'Ticket is already %', p_to; end if;
  v_from := t.status;

  if v_role <> 'admin' then
    select * into r from public.workflow_transitions where from_status = t.status and to_status = p_to;
    if not found then
      raise exception 'Transition % → % is not allowed by the workflow', t.status, p_to using errcode = '42501';
    end if;
    if not (v_role = any (r.allowed_roles)) then
      raise exception 'Your role cannot move a ticket from % to %', t.status, p_to using errcode = '42501';
    end if;
    if v_role <> 'lead' then
      if (r.relation = 'assignee' and t.assignee_id is distinct from v_uid)
         or (r.relation = 'reporter' and t.reporter_id is distinct from v_uid)
         or (r.relation = 'party' and v_uid not in (coalesce(t.assignee_id, '00000000-0000-0000-0000-000000000000'::uuid), t.reporter_id)) then
        raise exception 'Only the % of this ticket can make this change', case r.relation when 'party' then 'reporter or assignee' else r.relation end
          using errcode = '42501';
      end if;
    end if;
    if r.requires_comment and coalesce(btrim(p_comment), '') = '' then
      raise exception 'A comment is required for % → %', t.status, p_to;
    end if;
  end if;

  if p_to = 'DUPLICATE' then
    select id into v_dup from public.tickets where key = upper(btrim(p_duplicate_of)) and id <> t.id;
    if v_dup is null then raise exception 'Please give the Bug ID this duplicates (e.g. BUG-0012)'; end if;
  end if;

  update public.tickets set
    status            = p_to,
    fixed_in_revision = coalesce(nullif(btrim(p_fixed_in_revision), ''), fixed_in_revision),
    resolution        = coalesce(nullif(btrim(p_resolution), ''), resolution),
    duplicate_of      = coalesce(v_dup, duplicate_of),
    fixed_at          = case when p_to = 'FIXED' then now() else fixed_at end,
    verified_at       = case when p_to = 'VERIFIED' then now() when p_to = 'REOPENED' then null else verified_at end,
    closed_at         = case when public.is_terminal_status(p_to) then now() when p_to = 'REOPENED' then null else closed_at end,
    reopen_count      = reopen_count + case when p_to = 'REOPENED' then 1 else 0 end
  where id = t.id
  returning * into t;

  insert into public.ticket_status_history (ticket_id, from_status, to_status, changed_by, comment)
  values (t.id, v_from, p_to, v_uid, nullif(btrim(p_comment), ''));

  v_title := t.key || ': ' || t.title;
  v_label := replace(p_to::text, '_', ' ');

  -- one notification per recipient, most specific type wins
  v_type := case p_to when 'FIXED' then 'ready_for_verification' when 'CLOSED' then 'closed' when 'REOPENED' then 'status' else 'status' end;
  perform public.notify_user(t.reporter_id, v_uid, t.id, v_type,
    case p_to when 'FIXED' then 'Ready for verification: ' || v_title else v_title || ' → ' || v_label end, p_comment);

  v_type := case p_to when 'REOPENED' then 'reopened' when 'CLOSED' then 'closed' else 'status' end;
  if t.assignee_id is distinct from t.reporter_id then
    perform public.notify_user(t.assignee_id, v_uid, t.id, v_type,
      case p_to when 'REOPENED' then 'Bug reopened: ' || v_title else v_title || ' → ' || v_label end, p_comment);
  end if;

  perform public.write_audit('status_change', 'ticket', t.key,
    jsonb_build_object('to', p_to, 'comment', p_comment));
  return t;
end $$;

-- ---------------------------------------------------------------------
-- Workflow RPC: assign / reassign
-- ---------------------------------------------------------------------
create or replace function public.assign_ticket(p_ticket_id uuid, p_assignee uuid, p_note text default null)
returns public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets;
  v_uid uuid := auth.uid();
  v_old uuid;
  v_old_status public.ticket_status;
begin
  if not public.is_active_user() then raise exception 'Not authorised' using errcode = '42501'; end if;
  select * into t from public.tickets where id = p_ticket_id for update;
  if not found then raise exception 'Ticket not found'; end if;

  if not (public.is_lead_or_admin()
          or t.assignee_id = v_uid                               -- hand-off by current assignee
          or (t.assignee_id is null and t.reporter_id = v_uid))  -- reporter picks first assignee
  then
    raise exception 'Only a Lead/Admin, the current assignee, or the reporter (for unassigned bugs) can assign this ticket'
      using errcode = '42501';
  end if;
  if p_assignee is not null and not exists (select 1 from public.profiles where id = p_assignee and active) then
    raise exception 'Assignee is not an active user';
  end if;
  if public.is_terminal_status(t.status) then
    raise exception 'Reopen the ticket before reassigning it';
  end if;
  if t.assignee_id is not distinct from p_assignee then return t; end if;

  v_old := t.assignee_id;
  v_old_status := t.status;
  update public.tickets set
    assignee_id = p_assignee,
    assigned_at = now(),
    status = case when p_assignee is not null and status in ('NEW','OPEN') then 'ASSIGNED'::public.ticket_status
                  when p_assignee is null and status = 'ASSIGNED' then 'OPEN'::public.ticket_status
                  else status end
  where id = t.id returning * into t;

  insert into public.ticket_assignments (ticket_id, from_user_id, to_user_id, assigned_by, note)
  values (t.id, v_old, p_assignee, v_uid, nullif(btrim(p_note), ''));

  if t.status <> v_old_status then
    insert into public.ticket_status_history (ticket_id, from_status, to_status, changed_by, comment)
    values (t.id, v_old_status, t.status, v_uid, 'Assignment changed');
  end if;

  perform public.notify_user(p_assignee, v_uid, t.id, 'assigned',
    'Bug assigned to you: ' || t.key || ': ' || t.title, p_note);
  perform public.notify_user(v_old, v_uid, t.id, 'status',
    t.key || ' was reassigned', p_note);
  perform public.write_audit('assign', 'ticket', t.key,
    jsonb_build_object('from', v_old, 'to', p_assignee, 'note', p_note));
  return t;
end $$;

-- ---------------------------------------------------------------------
-- Comments: notify participants and @mentions
-- ---------------------------------------------------------------------
create or replace function public.comments_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  t public.tickets;
  v_mentioned uuid[];
  v_parent_author uuid;
  v_title text;
  u uuid;
begin
  select * into t from public.tickets where id = new.ticket_id;
  update public.tickets set updated_at = now() where id = new.ticket_id;
  v_title := t.key || ': ' || t.title;

  select coalesce(array_agg(p.id), '{}') into v_mentioned
  from public.profiles p
  where p.active and new.body ~* ('(^|[^a-z0-9._-])@' || regexp_replace(p.handle, '([.\-])', '\\\1', 'g') || '($|[^a-z0-9_-])');

  foreach u in array v_mentioned loop
    perform public.notify_user(u, new.author_id, t.id, 'mention', 'You were mentioned on ' || v_title, new.body);
  end loop;

  select author_id into v_parent_author from public.ticket_comments where id = new.parent_id;

  for u in
    select distinct x from unnest(array[t.reporter_id, t.assignee_id, v_parent_author]) x
    where x is not null and not (x = any (v_mentioned))
  loop
    perform public.notify_user(u, new.author_id, t.id, 'comment', 'New comment on ' || v_title, new.body);
  end loop;
  return new;
end $$;

create trigger comments_after_insert
  after insert on public.ticket_comments
  for each row execute function public.comments_after_insert();

create or replace function public.attachments_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.tickets set updated_at = now() where id = new.ticket_id;
  insert into public.ticket_field_changes (ticket_id, field, old_value, new_value, changed_by)
  values (new.ticket_id, 'attachment', null, new.file_name, new.uploaded_by);
  return new;
end $$;

create trigger attachments_after_insert
  after insert on public.ticket_attachments
  for each row execute function public.attachments_after_insert();

-- ---------------------------------------------------------------------
-- Overdue reminders (scheduled daily via pg_cron, see bottom)
-- ---------------------------------------------------------------------
create or replace function public.notify_overdue_tickets()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  n int := 0;
begin
  for t in
    select * from public.tickets
    where due_date < current_date
      and not public.is_terminal_status(status)
      and (overdue_notified_at is null or overdue_notified_at < now() - interval '20 hours')
  loop
    perform public.notify_user(t.assignee_id, null, t.id, 'overdue', 'Overdue: ' || t.key || ': ' || t.title,
      'Due date was ' || to_char(t.due_date, 'DD Mon YYYY'));
    if t.reporter_id is distinct from t.assignee_id then
      perform public.notify_user(t.reporter_id, null, t.id, 'overdue', 'Overdue: ' || t.key || ': ' || t.title,
        'Due date was ' || to_char(t.due_date, 'DD Mon YYYY'));
    end if;
    update public.tickets set overdue_notified_at = now() where id = t.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Dashboard & report aggregates (security invoker → RLS applies)
-- ---------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with t as (select * from public.tickets)
  select jsonb_build_object(
    'total',        (select count(*) from t),
    'open',         (select count(*) from t where not public.is_terminal_status(status)),
    'new',          (select count(*) from t where status in ('NEW','OPEN')),
    'assigned',     (select count(*) from t where status = 'ASSIGNED'),
    'in_progress',  (select count(*) from t where status = 'IN_PROGRESS'),
    'fixed',        (select count(*) from t where status = 'FIXED'),
    'reopened',     (select count(*) from t where status = 'REOPENED'),
    'closed',       (select count(*) from t where public.is_terminal_status(status)),
    'critical',     (select count(*) from t where severity = 'CRITICAL' and not public.is_terminal_status(status)),
    'overdue',      (select count(*) from t where due_date < current_date and not public.is_terminal_status(status)),
    'by_status',    (select coalesce(jsonb_agg(jsonb_build_object('name', status, 'value', c) order by c desc), '[]')
                     from (select status::text, count(*) c from t group by 1) s),
    'by_severity',  (select coalesce(jsonb_agg(jsonb_build_object('name', sl.label, 'code', sl.code, 'value', coalesce(c, 0)) order by sl.rank), '[]')
                     from public.severity_levels sl
                     left join (select severity, count(*) c from t group by 1) s on s.severity = sl.code
                     where sl.active),
    'by_project',   (select coalesce(jsonb_agg(jsonb_build_object('name', p.code, 'open', o, 'closed', cl) order by o + cl desc), '[]')
                     from (select project_id,
                                  count(*) filter (where not public.is_terminal_status(status)) o,
                                  count(*) filter (where public.is_terminal_status(status)) cl
                           from t group by 1) s join public.projects p on p.id = s.project_id),
    'by_ip',        (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'value', c) order by c desc), '[]')
                     from (select ip_id, count(*) c from t where ip_id is not null and not public.is_terminal_status(status)
                           group by 1 order by 2 desc limit 10) s join public.ips i on i.id = s.ip_id),
    'by_engineer',  (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'value', c) order by c desc), '[]')
                     from (select assignee_id, count(*) c from t where assignee_id is not null and not public.is_terminal_status(status)
                           group by 1 order by 2 desc limit 12) s join public.profiles p on p.id = s.assignee_id),
    'trend',        (select coalesce(jsonb_agg(jsonb_build_object('week', to_char(w, 'DD Mon'), 'raised', r, 'closed', c) order by w), '[]')
                     from (select w,
                                  (select count(*) from t where date_trunc('week', created_at) = w) r,
                                  (select count(*) from t where date_trunc('week', closed_at) = w) c
                           from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w) x)
  )
$$;

create or replace function public.report_stats(p_from date default null, p_to date default null, p_project uuid default null)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with t as (
    select * from public.tickets
    where (p_from is null or created_at >= p_from)
      and (p_to is null or created_at < p_to + 1)
      and (p_project is null or project_id = p_project)
  ),
  closed_by as (
    select h.changed_by, count(distinct h.ticket_id) c
    from public.ticket_status_history h join t on t.id = h.ticket_id
    where h.to_status = 'CLOSED' group by 1
  ),
  people as (
    select p.id, p.full_name, p.role from public.profiles p
  )
  select jsonb_build_object(
    'total',            (select count(*) from t),
    'open',             (select count(*) from t where not public.is_terminal_status(status)),
    'closed',           (select count(*) from t where public.is_terminal_status(status)),
    'reopened_pct',     (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where reopen_count > 0) / count(*), 1) end from t),
    'overdue',          (select count(*) from t where due_date < current_date and not public.is_terminal_status(status)),
    'avg_resolution_h', (select round(extract(epoch from avg(fixed_at - created_at)) / 3600.0, 1) from t where fixed_at is not null),
    'avg_verification_h', (select round(extract(epoch from avg(coalesce(verified_at, closed_at) - fixed_at)) / 3600.0, 1)
                           from t where fixed_at is not null and coalesce(verified_at, closed_at) > fixed_at),
    'per_engineer',     (select coalesce(jsonb_agg(row_to_json(x) order by x.raised + x.fixed + x.closed desc), '[]') from (
                           select pe.full_name as name, pe.role,
                             (select count(*) from t where reporter_id = pe.id) raised,
                             (select count(*) from t where assignee_id = pe.id and not public.is_terminal_status(status)) assigned_open,
                             (select count(*) from t where assignee_id = pe.id and fixed_at is not null) fixed,
                             coalesce((select c from closed_by where changed_by = pe.id), 0) closed
                           from people pe) x
                         where x.raised + x.assigned_open + x.fixed + x.closed > 0),
    'by_severity',      (select coalesce(jsonb_agg(jsonb_build_object('name', sl.label, 'code', sl.code, 'value', coalesce(c, 0)) order by sl.rank), '[]')
                         from public.severity_levels sl left join (select severity, count(*) c from t group by 1) s on s.severity = sl.code),
    'by_project',       (select coalesce(jsonb_agg(jsonb_build_object('name', p.code, 'value', c) order by c desc), '[]')
                         from (select project_id, count(*) c from t group by 1) s join public.projects p on p.id = s.project_id),
    'by_ip',            (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'value', c) order by c desc), '[]')
                         from (select ip_id, count(*) c from t where ip_id is not null group by 1) s join public.ips i on i.id = s.ip_id),
    'by_type',          (select coalesce(jsonb_agg(jsonb_build_object('name', b.label, 'value', c) order by c desc), '[]')
                         from (select bug_type, count(*) c from t group by 1) s join public.bug_types b on b.code = s.bug_type),
    'monthly',          (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'), 'raised', r, 'closed', c) order by m), '[]')
                         from (select m,
                                 (select count(*) from t where date_trunc('month', created_at) = m) r,
                                 (select count(*) from t where date_trunc('month', closed_at) = m) c
                               from generate_series(date_trunc('month', coalesce(p_from::timestamptz, now() - interval '11 months')),
                                                    date_trunc('month', coalesce(p_to::timestamptz, now())), interval '1 month') m) x),
    'aging',            (select jsonb_build_array(
                           jsonb_build_object('name', '0–7 days',   'value', count(*) filter (where now() - created_at <= interval '7 days')),
                           jsonb_build_object('name', '8–14 days',  'value', count(*) filter (where now() - created_at >  interval '7 days'  and now() - created_at <= interval '14 days')),
                           jsonb_build_object('name', '15–30 days', 'value', count(*) filter (where now() - created_at >  interval '14 days' and now() - created_at <= interval '30 days')),
                           jsonb_build_object('name', '31–60 days', 'value', count(*) filter (where now() - created_at >  interval '30 days' and now() - created_at <= interval '60 days')),
                           jsonb_build_object('name', '60+ days',   'value', count(*) filter (where now() - created_at >  interval '60 days')))
                         from t where not public.is_terminal_status(status))
  )
$$;

create or replace function public.ticket_counts()
returns table (project_id uuid, ip_id uuid, is_project_total boolean, open_count bigint, total_count bigint)
language sql stable security invoker set search_path = ''
as $$
  select project_id, ip_id, grouping(ip_id) = 1,
         count(*) filter (where not public.is_terminal_status(status)), count(*)
  from public.tickets
  group by grouping sets ((project_id), (project_id, ip_id))
$$;

-- ---------------------------------------------------------------------
-- Audit triggers on configuration / admin-managed tables
-- ---------------------------------------------------------------------
create trigger audit_allowed_emails after insert or update or delete on public.allowed_emails for each row execute function public.audit_row();
create trigger audit_projects       after insert or update or delete on public.projects       for each row execute function public.audit_row();
create trigger audit_project_members after insert or delete on public.project_members for each row execute function public.audit_row();
create trigger audit_ips            after insert or update or delete on public.ips            for each row execute function public.audit_row();
create trigger audit_modules        after insert or update or delete on public.modules        for each row execute function public.audit_row();
create trigger audit_workflow       after insert or update or delete on public.workflow_transitions for each row execute function public.audit_row();
create trigger audit_severity       after insert or update or delete on public.severity_levels for each row execute function public.audit_row();
create trigger audit_priority       after insert or update or delete on public.priority_levels for each row execute function public.audit_row();
create trigger audit_bug_types      after insert or update or delete on public.bug_types      for each row execute function public.audit_row();
create trigger audit_categories     after insert or update or delete on public.bug_categories for each row execute function public.audit_row();
create trigger audit_settings       after insert or update or delete on public.app_settings   for each row execute function public.audit_row();

-- =====================================================================
-- Privileges: no anonymous access; column-level update grants so that
-- workflow fields can only change through the RPCs above.
-- =====================================================================
revoke all on all tables    in schema public from anon;
revoke all on all functions in schema public from anon, public;
revoke all on all sequences in schema public from anon;

revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;

grant insert on public.tickets, public.ticket_comments, public.ticket_attachments,
               public.projects, public.project_members, public.ips, public.modules,
               public.allowed_emails, public.severity_levels, public.priority_levels,
               public.bug_types, public.bug_categories, public.workflow_transitions, public.app_settings
  to authenticated;
grant usage on sequence public.ticket_number_seq to authenticated;

-- ticket fields editable by reporter / assignee / lead / admin (NOT status, assignee, reporter, lifecycle timestamps)
grant update (title, project_id, ip_id, module_id, submodule, rtl_revision, fixed_in_revision, category, severity,
              priority, bug_type, description, steps_to_reproduce, test_case, test_seed, sim_environment, eda_tool,
              assertion_id, regression_status, expected_result, actual_result, root_cause, suggested_fix, notes,
              resolution, due_date)
  on public.tickets to authenticated;
grant update (is_important) on public.ticket_comments to authenticated;
grant update (full_name, notification_prefs, last_seen_at) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update on public.projects, public.ips, public.modules, public.allowed_emails, public.severity_levels,
                public.priority_levels, public.bug_types, public.bug_categories, public.workflow_transitions,
                public.app_settings to authenticated;
grant delete on public.project_members, public.ips, public.modules, public.allowed_emails,
                public.workflow_transitions to authenticated;

grant execute on function public.current_app_role(), public.is_active_user(), public.is_admin(),
  public.is_lead_or_admin(), public.is_terminal_status(public.ticket_status),
  public.change_ticket_status(uuid, public.ticket_status, text, text, text, text),
  public.assign_ticket(uuid, uuid, text), public.dashboard_stats(), public.ticket_counts(), public.report_stats(date, date, uuid)
  to authenticated;

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.allowed_emails        enable row level security;
alter table public.profiles              enable row level security;
alter table public.severity_levels       enable row level security;
alter table public.priority_levels       enable row level security;
alter table public.bug_types             enable row level security;
alter table public.bug_categories        enable row level security;
alter table public.workflow_transitions  enable row level security;
alter table public.app_settings          enable row level security;
alter table public.projects              enable row level security;
alter table public.project_members       enable row level security;
alter table public.ips                   enable row level security;
alter table public.modules               enable row level security;
alter table public.tickets               enable row level security;
alter table public.ticket_assignments    enable row level security;
alter table public.ticket_status_history enable row level security;
alter table public.ticket_field_changes  enable row level security;
alter table public.ticket_comments       enable row level security;
alter table public.ticket_attachments    enable row level security;
alter table public.notifications         enable row level security;
alter table public.audit_logs            enable row level security;

-- allowlist: admins manage; leads may read
create policy allowlist_read  on public.allowed_emails for select to authenticated using (public.is_lead_or_admin());
create policy allowlist_write on public.allowed_emails for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles: every active user sees the team directory; users edit only themselves (columns limited by grants)
create policy profiles_read   on public.profiles for select to authenticated using (public.is_active_user());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- configuration tables: readable by all active users, writable by admin
do $$
declare tbl text;
begin
  foreach tbl in array array['severity_levels','priority_levels','bug_types','bug_categories','workflow_transitions','app_settings']
  loop
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_active_user())', tbl);
    execute format('create policy %1$s_admin on public.%1$s for all to authenticated using (public.is_admin()) with check (public.is_admin())', tbl);
  end loop;
end $$;

-- projects / IPs / modules: all active users read; admins and leads manage
create policy projects_read   on public.projects for select to authenticated using (public.is_active_user());
create policy projects_insert on public.projects for insert to authenticated with check (public.is_lead_or_admin());
create policy projects_update on public.projects for update to authenticated
  using (public.is_admin() or (public.is_lead_or_admin() and (lead_id = auth.uid() or created_by = auth.uid())))
  with check (public.is_lead_or_admin());

create policy members_read  on public.project_members for select to authenticated using (public.is_active_user());
create policy members_write on public.project_members for all to authenticated
  using (public.is_lead_or_admin()) with check (public.is_lead_or_admin());

create policy ips_read  on public.ips for select to authenticated using (public.is_active_user());
create policy ips_write on public.ips for all to authenticated using (public.is_lead_or_admin()) with check (public.is_lead_or_admin());
create policy modules_read  on public.modules for select to authenticated using (public.is_active_user());
create policy modules_write on public.modules for all to authenticated using (public.is_lead_or_admin()) with check (public.is_lead_or_admin());

-- tickets
create policy tickets_read   on public.tickets for select to authenticated using (public.is_active_user());
create policy tickets_insert on public.tickets for insert to authenticated
  with check (public.is_active_user() and reporter_id = auth.uid());
create policy tickets_update on public.tickets for update to authenticated
  using (public.is_lead_or_admin() or reporter_id = auth.uid() or assignee_id = auth.uid())
  with check (public.is_active_user());

-- history tables: read-only for users; written only by triggers / RPCs
create policy assignments_read on public.ticket_assignments    for select to authenticated using (public.is_active_user());
create policy status_hist_read on public.ticket_status_history for select to authenticated using (public.is_active_user());
create policy field_hist_read  on public.ticket_field_changes  for select to authenticated using (public.is_active_user());

-- comments: append-only discussion (no delete, only the "important" flag can change)
create policy comments_read   on public.ticket_comments for select to authenticated using (public.is_active_user());
create policy comments_insert on public.ticket_comments for insert to authenticated
  with check (public.is_active_user() and author_id = auth.uid());
create policy comments_flag   on public.ticket_comments for update to authenticated
  using (public.is_lead_or_admin() or author_id = auth.uid()
         or exists (select 1 from public.tickets t where t.id = ticket_id and auth.uid() in (t.reporter_id, t.assignee_id)))
  with check (true);

-- attachments: append-only
create policy attachments_read   on public.ticket_attachments for select to authenticated using (public.is_active_user());
create policy attachments_insert on public.ticket_attachments for insert to authenticated
  with check (public.is_active_user() and uploaded_by = auth.uid()
              and storage_path like ticket_id::text || '/%');

-- notifications: own only
create policy notifications_read   on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit log: admins only
create policy audit_read on public.audit_logs for select to authenticated using (public.is_admin());

-- =====================================================================
-- Storage: private bucket for evidence files
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 26214400)   -- 25 MB per file (free plan max is 50 MB)
on conflict (id) do nothing;

create policy "attachments: active users read"
  on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_active_user());

create policy "attachments: active users upload into a ticket folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and public.is_active_user()
    and exists (select 1 from public.tickets t where t.id::text = (storage.foldername(name))[1])
  );
-- no update / delete policies: evidence is permanent

-- =====================================================================
-- Daily overdue reminders at 03:30 UTC (09:00 IST) using pg_cron
-- =====================================================================
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('silicontrack-overdue', '30 3 * * *', 'select public.notify_overdue_tickets()');
exception when others then
  raise notice 'pg_cron not available (%). Enable it in Supabase → Database → Extensions to get overdue reminders.', sqlerrm;
end $$;
-- =====================================================================
-- SiliconTrack – default configuration (NOT users; safe for production).
-- Admins can change all of this later from the Admin Console.
-- =====================================================================

insert into public.severity_levels (code, label, rank, color) values
  ('CRITICAL', 'Critical', 1, '#dc2626'),
  ('HIGH',     'High',     2, '#ea580c'),
  ('MEDIUM',   'Medium',   3, '#ca8a04'),
  ('LOW',      'Low',      4, '#64748b');

insert into public.priority_levels (code, label, rank, color) values
  ('P0', 'P0 – Blocker', 1, '#dc2626'),
  ('P1', 'P1 – Urgent',  2, '#ea580c'),
  ('P2', 'P2 – Normal',  3, '#2563eb'),
  ('P3', 'P3 – Low',     4, '#64748b');

insert into public.bug_types (code, label, sort_order) values
  ('FUNCTIONAL',  'Functional Bug',               10),
  ('PROTOCOL',    'Protocol Violation',           20),
  ('TIMING',      'Timing Issue',                 30),
  ('RESET',       'Reset Issue',                  40),
  ('RTL',         'RTL Issue',                    50),
  ('ASSERTION',   'Assertion Failure',            60),
  ('SIMULATION',  'Simulation Failure',           70),
  ('FORMAL',      'Formal Verification Failure',  80),
  ('COVERAGE',    'Coverage Issue',               90),
  ('INTEGRATION', 'Integration Issue',           100),
  ('PERFORMANCE', 'Performance Issue',           110),
  ('CDC_RDC',     'CDC / RDC Issue',             120),
  ('LINT',        'Lint Violation',              130),
  ('OTHER',       'Other',                       999);

insert into public.bug_categories (code, label, sort_order) values
  ('DESIGN',     'Design (RTL)',                  10),
  ('TESTBENCH',  'Testbench / Verification Env', 20),
  ('SPEC',       'Specification',                 30),
  ('INTEGRATION','SoC Integration',               40),
  ('PD',         'Physical Design',               50),
  ('FLOW',       'Tools / Flow / Scripts',        60),
  ('DOC',        'Documentation',                 70);

insert into public.app_settings (key, value) values
  ('company',      '{"name":"KYROS Semi","app_name":"SiliconTrack","tagline":"VLSI Engineering Issue Management"}'),
  ('attachments',  '{"max_mb":25,"allowed_extensions":["png","jpg","jpeg","gif","webp","svg","pdf","txt","log","csv","json","xml","html","v","sv","svh","vh","vhd","vhdl","sdc","upf","tcl","py","pl","sh","f","do","vcd","fst","fsdb","wlf","shm","gz","zip","tgz","xz","7z","xlsx","docx","pptx","md","yaml","yml","rpt","cov","ucdb","vdb"]}'),
  ('tickets',      '{"default_due_days":{"CRITICAL":3,"HIGH":7,"MEDIUM":14,"LOW":30}}');

-- ---------------------------------------------------------------------
-- Default workflow (Admins bypass all rules; Leads ignore "relation")
-- ---------------------------------------------------------------------
do $$
declare
  eng   public.app_role[] := array['dv_engineer','rtl_engineer','pd_engineer','lead']::public.app_role[];
  dv    public.app_role[] := array['dv_engineer','lead']::public.app_role[];
  lead  public.app_role[] := array['lead']::public.app_role[];
  s     public.ticket_status;
  active_states public.ticket_status[] := array['NEW','OPEN','ASSIGNED','IN_PROGRESS','REOPENED','NEEDS_INFO','ON_HOLD']::public.ticket_status[];
begin
  insert into public.workflow_transitions (from_status, to_status, allowed_roles, relation, requires_comment) values
    ('NEW',         'OPEN',        dv,   'any',      false),
    -- designer picks up the work
    ('ASSIGNED',    'IN_PROGRESS', eng,  'assignee', false),
    ('OPEN',        'IN_PROGRESS', eng,  'assignee', false),
    ('REOPENED',    'IN_PROGRESS', eng,  'assignee', false),
    -- designer delivers a fix
    ('IN_PROGRESS', 'FIXED',       eng,  'assignee', true),
    ('ASSIGNED',    'FIXED',       eng,  'assignee', true),
    ('REOPENED',    'FIXED',       eng,  'assignee', true),
    -- DV verifies and closes, or reopens with new evidence
    ('FIXED',       'VERIFIED',    dv,   'any',      false),
    ('VERIFIED',    'CLOSED',      dv,   'any',      false),
    ('FIXED',       'REOPENED',    dv,   'any',      true),
    ('VERIFIED',    'REOPENED',    dv,   'any',      true),
    ('CLOSED',      'REOPENED',    dv,   'any',      true),
    ('REJECTED',    'REOPENED',    dv,   'reporter', true),
    ('DUPLICATE',   'REOPENED',    lead, 'any',      true),
    -- resume from hold / info requests
    ('ON_HOLD',     'OPEN',        lead, 'any',      false),
    ('ON_HOLD',     'ASSIGNED',    lead, 'any',      false),
    ('ON_HOLD',     'IN_PROGRESS', eng,  'assignee', false),
    ('NEEDS_INFO',  'OPEN',        eng,  'party',    false),
    ('NEEDS_INFO',  'ASSIGNED',    eng,  'party',    false),
    ('NEEDS_INFO',  'IN_PROGRESS', eng,  'party',    false);

  foreach s in array active_states loop
    if s <> 'ON_HOLD' then
      insert into public.workflow_transitions (from_status, to_status, allowed_roles, relation, requires_comment)
      values (s, 'ON_HOLD', lead, 'any', true);
    end if;
    if s <> 'NEEDS_INFO' then
      insert into public.workflow_transitions (from_status, to_status, allowed_roles, relation, requires_comment)
      values (s, 'NEEDS_INFO', eng, 'party', true);
    end if;
    insert into public.workflow_transitions (from_status, to_status, allowed_roles, relation, requires_comment)
    values (s, 'REJECTED',  eng, 'assignee', true),
           (s, 'DUPLICATE', eng, 'party',    true);
  end loop;
end $$;

-- =====================================================================
-- SiliconTrack – hardening: Supabase grants EXECUTE on new public functions
-- to anon/authenticated by default. Internal helpers and trigger functions
-- must not be callable through /rest/v1/rpc (e.g. a user could otherwise
-- create fake notifications via notify_user or forge audit_logs rows).
-- =====================================================================
revoke execute on function
  public.notify_user(uuid, uuid, uuid, text, text, text),
  public.write_audit(text, text, text, jsonb),
  public.notify_overdue_tickets(),
  public.audit_row(),
  public.enforce_email_allowlist(),
  public.handle_new_auth_user(),
  public.sync_allowlist_to_profile(),
  public.revoke_sessions_on_deactivate(),
  public.touch_updated_at(),
  public.tickets_before_insert(),
  public.tickets_after_insert(),
  public.tickets_before_update(),
  public.tickets_after_update(),
  public.comments_after_insert(),
  public.attachments_after_insert()
from public, anon, authenticated;

alter function public.is_terminal_status(public.ticket_status) set search_path = '';
