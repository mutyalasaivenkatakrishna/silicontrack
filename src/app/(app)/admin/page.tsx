import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { PageHeader } from "@/components/ui";
import { AuditTable, LookupAdmin, SettingsAdmin, UsersAdmin, WorkflowAdmin, type AllowedRow, type TransitionRow } from "@/components/AdminConsole";
import { cn } from "@/lib/utils";

export const metadata = { title: "Admin Console" };

const TABS = [
  ["users", "Users & allowlist"], ["workflow", "Workflow rules"], ["config", "Severity / priority / types"],
  ["projects", "Projects & IPs"], ["settings", "Application settings"], ["audit", "Audit log"],
] as const;

export default async function Admin({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requireRole(["admin"]);
  const { tab = "users", q } = await searchParams;
  const s = await createClient();
  let body: React.ReactNode = null;

  if (tab === "users") {
    const [{ data: allowed }, { data: profiles }] = await Promise.all([
      s.from("allowed_emails").select("*").order("email"),
      s.from("profiles").select("email,last_seen_at"),
    ]);
    const reg = new Map((profiles ?? []).map((p) => [p.email, p]));
    const rows = (allowed ?? []).map((a) => ({ ...a, registered: reg.has(a.email), last_seen_at: reg.get(a.email)?.last_seen_at ?? null })) as AllowedRow[];
    body = <UsersAdmin rows={rows} />;
  } else if (tab === "workflow") {
    const { data } = await s.from("workflow_transitions").select("*");
    body = <WorkflowAdmin rows={(data ?? []) as TransitionRow[]} />;
  } else if (tab === "config") {
    const lk = await getLookups();
    body = (
      <div className="grid gap-4 lg:grid-cols-2">
        <LookupAdmin title="Severity levels" table="severity_levels" withColor rows={lk.severities.map((x) => ({ code: x.code, label: x.label, order: x.rank, active: x.active, color: (x as { color?: string }).color }))} />
        <LookupAdmin title="Priority levels" table="priority_levels" withColor rows={lk.priorities.map((x) => ({ code: x.code, label: x.label, order: x.rank, active: x.active, color: (x as { color?: string }).color }))} />
        <LookupAdmin title="Bug types" table="bug_types" rows={lk.bugTypes.map((x) => ({ code: x.code, label: x.label, order: (x as { sort_order?: number }).sort_order ?? 100, active: x.active }))} />
        <LookupAdmin title="Bug categories" table="bug_categories" rows={lk.categories.map((x) => ({ code: x.code, label: x.label, order: (x as { sort_order?: number }).sort_order ?? 100, active: x.active }))} />
      </div>
    );
  } else if (tab === "projects") {
    body = <p className="text-sm">Projects, IPs, modules, leads and members are managed on the <Link className="link" href="/projects">Projects</Link> page (Admins and Leads).</p>;
  } else if (tab === "settings") {
    const [{ data }, lk] = await Promise.all([s.from("app_settings").select("key,value"), getLookups()]);
    const m = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
    body = <SettingsAdmin company={m.company ?? { name: "KYROS Semi" }} attachments={m.attachments ?? { max_mb: 25, allowed_extensions: [] }} tickets={m.tickets ?? {}} severities={lk.severities} />;
  } else if (tab === "audit") {
    let query = s.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(300);
    if (q) query = query.or(`entity_id.ilike.*${q.replace(/[,()*]/g, "")}*,actor_email.ilike.*${q.replace(/[,()*]/g, "")}*`);
    const { data } = await query;
    body = (
      <div className="space-y-3">
        <form className="flex gap-2"><input type="hidden" name="tab" value="audit" /><input className="input max-w-xs" name="q" defaultValue={q} placeholder="Filter by user email or entity id (e.g. BUG-0012)" /><button className="btn-secondary">Filter</button></form>
        <AuditTable rows={data ?? []} />
      </div>
    );
  }

  return (
    <>
      <PageHeader crumb="Administration / Admin Console" title="Admin Console" />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-700">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin?tab=${k}`} className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium",
            tab === k ? "border-brand-600 text-brand-600 dark:text-blue-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200")}>{l}</Link>
        ))}
      </div>
      <div className="card p-4">{body}</div>
    </>
  );
}
