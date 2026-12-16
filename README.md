# SiliconTrack – VLSI Engineering Issue Management System

Bug tracking and issue management for **KYROS Semi** RTL design, DV, IP/SoC verification and physical design teams.
Next.js 16 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, row-level security) · Recharts.

**To launch on free tiers, follow [docs/LAUNCH.md](docs/LAUNCH.md).**

## Features
- **Company-email allowlist login**: password or email link, email verification, password reset, no public registration. Deactivate a user and they lose access at once.
- **Roles**: Admin, Project Manager/Lead, DV Engineer, RTL Design Engineer, Physical Design Engineer. Enforced in the database, not only in the UI.
- **Dashboard**: 8 summary cards, 8 work queues (my assigned, waiting for verification, critical/high, overdue, recently raised, my reported, pending RTL response, recently updated), 6 charts.
- **Raise a Bug**: auto IDs (`BUG-0001`), project → IP → module cascade, severity/priority/bug type/category, RTL revision, testcase, seed, simulator/EDA tool, assertion ID, regression status, expected/actual, root cause, suggested fix, due date (defaults by severity), and multiple evidence files.
- **Lifecycle**: NEW → OPEN → ASSIGNED → IN PROGRESS → FIXED (ready for verification) → VERIFIED → CLOSED, plus REOPENED, REJECTED, DUPLICATE, ON HOLD and NEEDS MORE INFO. Transitions are configurable per role in the Admin Console, and some can require a comment.
- **Ticket page**: details, threaded discussion (replies, @mentions, important flag, attachments, comment types), attachments, and an activity timeline covering status, assignment and every field change.
- **Permanent history**: comments, attachments and history cannot be edited or deleted, and accounts are deactivated rather than removed.
- **Issues table**: global search (title, BUG-ID, testcase, assertion, full text), 11 quick views, filters, sorting, pagination, CSV/Excel export.
- **Projects**: Project → IP → Module hierarchy, IP owners, leads and members.
- **Notifications**: in-app with unread badges and per-type preferences, plus optional email (Resend). A daily overdue reminder runs through pg_cron.
- **Reports**: per-engineer raised/fixed/closed, average resolution and verification time, open vs closed, distributions, monthly trend, reopened %, overdue count, aging. Date and project filters, CSV/Excel export.
- **Admin Console**: users and allowlist (bulk add), roles, activation, workflow rules, severity/priority/type/category config, attachment and due-date settings, audit log.
- Navy/white enterprise UI, dark mode, responsive layout.

## Architecture
```
Browser ──► Next.js (Vercel)  ── server components / server actions / route handlers
   │              │  user's JWT (cookies) → every query runs under RLS as that user
   │              ▼
   └──uploads──► Supabase ── Postgres (tables, triggers, RPCs, RLS, pg_cron)
                          ── Auth (email+password, magic link, verification, reset)
                          ── Storage (private "attachments" bucket, signed URLs)
                 Resend ◄── server (optional e-mail copies of notifications)
```
- All business rules live in Postgres, so the UI cannot bypass them:
  - The allowlist is enforced by a trigger on `auth.users`.
  - Workflow changes go only through `change_ticket_status()` and `assign_ticket()` (SECURITY DEFINER).
  - Column-level grants stop users from editing status, assignee or reporter directly.
  - Notifications and history are written by triggers.
- The service-role key is used only on the server to send notification emails and to sync the storage size limit.

## Database (supabase/migrations)
| Table | Purpose |
|---|---|
| `allowed_emails` | company allowlist + role/team/active (source of truth for access) |
| `profiles` | one per user: name, @handle, role, notification prefs |
| `projects`, `project_members`, `ips`, `modules` | hierarchy |
| `tickets` | bugs; `key` generated `BUG-0001`; full-text `fts` column |
| `ticket_assignments`, `ticket_status_history`, `ticket_field_changes` | permanent history |
| `ticket_comments`, `ticket_attachments` | append-only discussion & evidence |
| `notifications` | in-app notifications (+ e-mail delivery stamp) |
| `audit_logs` | admin/config/ticket audit trail |
| `severity_levels`, `priority_levels`, `bug_types`, `bug_categories`, `workflow_transitions`, `app_settings` | admin configuration |

## Default permissions
| Action | Admin | Lead | DV | RTL / PD |
|---|---|---|---|---|
| View all projects & bugs | ✓ | ✓ | ✓ | ✓ |
| Raise bug | ✓ | ✓ | ✓ | ✓ |
| Edit bug details | ✓ | ✓ | reporter/assignee | reporter/assignee |
| Assign / reassign | ✓ | ✓ | own unassigned bug | hand off if assignee |
| Start work / mark Fixed | ✓ | ✓ | if assignee | if assignee |
| Verify / Close / Reopen | ✓ | ✓ | ✓ | – |
| Reject / Duplicate / Needs info | ✓ | ✓ | if party | if party |
| Projects, IPs, modules | ✓ | ✓ | – | – |
| Users, workflow, config, audit | ✓ | – | – | – |
All workflow rows can be changed in **Admin Console → Workflow rules**.

## Development
```bash
npm install
npx supabase start                    # local Postgres/Auth/Storage (Docker)
cp .env.example .env.local            # use the keys printed by supabase start
DEMO_SEED=yes node --env-file=.env.local scripts/seed-demo.mjs
npm run dev
node --env-file=.env.local tests/security.test.mjs   # 22 database security tests
npm run build && npm run lint
```
Demo users (local only): `admin@`, `priya.lead@`, `arjun.dv@`, `neha.dv@`, `karthik.rtl@`, `sneha.rtl@`, `vikram.pd@` + `demo.kyrossemi.test`, password `Demo12345`.

`supabase/setup_all_in_one.sql` is the concatenation of the migrations for pasting into the hosted SQL editor. Regenerate it with `cat supabase/migrations/*.sql > supabase/setup_all_in_one.sql` after changing migrations.
