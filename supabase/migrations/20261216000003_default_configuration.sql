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
