import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowRight, Download, FileText, GitCommit, MessageSquare, Paperclip, UserPlus } from "lucide-react";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { getSettings } from "@/lib/settings";
import { ATTACHMENT_KINDS, REGRESSION_STATUS, STATUSES, type AttachmentKind, type TicketStatus } from "@/lib/constants";
import { Avatar, Person, PriorityBadge, SeverityBadge, StatusBadge } from "@/components/ui";
import { RichText } from "@/components/RichText";
import { Tabs } from "@/components/Tabs";
import { WorkflowActions } from "@/components/WorkflowActions";
import { Discussion, type AttachmentRow, type CommentRow } from "@/components/Discussion";
import { cn, fmtDate, fmtDateTime, formatBytes, isOverdue, timeAgo } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  return { title: (await params).key.toUpperCase() };
}

const P = "id,full_name";
const FIELD_LABEL: Record<string, string> = {
  title: "Title", project_id: "Project", ip_id: "IP", module_id: "Module", submodule: "Submodule", rtl_revision: "RTL revision",
  fixed_in_revision: "Fixed in revision", category: "Category", severity: "Severity", priority: "Priority", bug_type: "Bug type",
  description: "Description", steps_to_reproduce: "Steps to reproduce", test_case: "Test case", test_seed: "Seed",
  sim_environment: "Simulation environment", eda_tool: "EDA tool", assertion_id: "Assertion ID", regression_status: "Regression status",
  expected_result: "Expected result", actual_result: "Actual result", root_cause: "Root cause", suggested_fix: "Suggested fix",
  notes: "Notes", resolution: "Resolution", due_date: "Due date", attachment: "Attachment",
};
const SHORT_FIELDS = new Set(["title", "submodule", "rtl_revision", "fixed_in_revision", "category", "severity", "priority", "bug_type", "test_case", "test_seed", "eda_tool", "assertion_id", "regression_status", "due_date", "attachment"]);

export default async function TicketPage({ params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key.toUpperCase();
  const [me, lookups, settings] = await Promise.all([getProfile(), getLookups(), getSettings()]);
  const supabase = await createClient();

  const { data: t, error: tErr } = await supabase.from("tickets").select(
    `*, project:projects(id,code,name,lead_id), ip:ips(id,name), module:modules(id,name),
     reporter:profiles!tickets_reporter_id_fkey(id,full_name,role,email), assignee:profiles!tickets_assignee_id_fkey(id,full_name,role,email),
     dup:duplicate_of(key,title)`,
  ).eq("key", key).maybeSingle();
  if (tErr) throw new Error(tErr.message);
  if (!t) notFound();

  const [comments, attachments, statusHist, assignHist, fieldHist, transitions] = await Promise.all([
    supabase.from("ticket_comments").select("id,parent_id,body,kind,is_important,created_at,author:profiles(id,full_name,role,handle)").eq("ticket_id", t.id).order("created_at"),
    supabase.from("ticket_attachments").select("id,comment_id,file_name,size_bytes,kind,created_at,mime_type,uploader:profiles(full_name)").eq("ticket_id", t.id).order("created_at"),
    supabase.from("ticket_status_history").select(`id,from_status,to_status,comment,created_at,by:profiles(${P})`).eq("ticket_id", t.id).order("created_at"),
    supabase.from("ticket_assignments").select(`id,note,created_at,from:profiles!ticket_assignments_from_user_id_fkey(${P}),to:profiles!ticket_assignments_to_user_id_fkey(${P}),by:profiles!ticket_assignments_assigned_by_fkey(${P})`).eq("ticket_id", t.id).order("created_at"),
    supabase.from("ticket_field_changes").select(`id,field,old_value,new_value,created_at,by:profiles(${P})`).eq("ticket_id", t.id).order("created_at"),
    supabase.from("workflow_transitions").select("to_status,allowed_roles,relation,requires_comment").eq("from_status", t.status),
  ]);

  const status = t.status as TicketStatus;
  const isAdmin = me.role === "admin";
  const isLead = me.role === "lead";
  const isReporter = t.reporter_id === me.id;
  const isAssignee = t.assignee_id === me.id;
  const relOk = (rel: string) => isLead || rel === "any" || (rel === "assignee" && isAssignee) || (rel === "reporter" && isReporter) || (rel === "party" && (isAssignee || isReporter));
  const allowed = isAdmin
    ? STATUSES.filter((s) => s !== status).map((s) => ({ to: s, requiresComment: (transitions.data ?? []).find((r) => r.to_status === s)?.requires_comment ?? false }))
    : (transitions.data ?? []).filter((r) => (r.allowed_roles as string[]).includes(me.role) && relOk(r.relation)).map((r) => ({ to: r.to_status as TicketStatus, requiresComment: r.requires_comment }));
  const terminal = ["CLOSED", "REJECTED", "DUPLICATE"].includes(status);
  const canAssign = !terminal && (isAdmin || isLead || isAssignee || (!t.assignee_id && isReporter));
  const canEdit = isAdmin || isLead || isReporter || isAssignee;

  const cs = (comments.data ?? []) as unknown as CommentRow[];
  const atts = (attachments.data ?? []) as unknown as (AttachmentRow & { mime_type: string | null; uploader: { full_name: string } | null })[];
  const sev = lookups.severities.find((s) => s.code === t.severity);
  const bugType = lookups.bugTypes.find((s) => s.code === t.bug_type)?.label ?? t.bug_type;
  const category = lookups.categories.find((s) => s.code === t.category)?.label;
  const people = lookups.people.filter((p) => p.active);

  // ---- Timeline -------------------------------------------------------------
  type Ev = { at: string; icon: React.ReactNode; who?: string; text: React.ReactNode; note?: string | null };
  const ev: Ev[] = [];
  for (const h of (statusHist.data ?? []) as unknown as { from_status: TicketStatus | null; to_status: TicketStatus; comment: string | null; created_at: string; by: { full_name: string } | null }[]) {
    ev.push({ at: h.created_at, icon: <ArrowRight className="h-3.5 w-3.5" />, who: h.by?.full_name,
      text: h.from_status ? <>changed status <StatusBadge status={h.from_status} /> → <StatusBadge status={h.to_status} /></> : <>raised this bug as <StatusBadge status={h.to_status} /></>,
      note: h.from_status ? h.comment : null });
  }
  for (const a of (assignHist.data ?? []) as unknown as { note: string | null; created_at: string; from: { full_name: string } | null; to: { full_name: string } | null; by: { full_name: string } | null }[]) {
    ev.push({ at: a.created_at, icon: <UserPlus className="h-3.5 w-3.5" />, who: a.by?.full_name,
      text: a.to ? <>assigned to <b>{a.to.full_name}</b>{a.from ? <> (from {a.from.full_name})</> : null}</> : <>removed assignee {a.from?.full_name}</>, note: a.note });
  }
  for (const f of (fieldHist.data ?? []) as unknown as { field: string; old_value: string | null; new_value: string | null; created_at: string; by: { full_name: string } | null }[]) {
    const label = FIELD_LABEL[f.field] ?? f.field;
    ev.push({ at: f.created_at, icon: f.field === "attachment" ? <Paperclip className="h-3.5 w-3.5" /> : <GitCommit className="h-3.5 w-3.5" />, who: f.by?.full_name ?? undefined,
      text: f.field === "attachment" ? <>attached <span className="font-mono">{f.new_value}</span></>
        : SHORT_FIELDS.has(f.field) && !f.field.endsWith("_id") ? <>changed <b>{label}</b> from <code className="text-xs">{f.old_value ?? "—"}</code> to <code className="text-xs">{f.new_value ?? "—"}</code></>
        : <>updated <b>{label}</b></> });
  }
  for (const c of cs) ev.push({ at: c.created_at, icon: <MessageSquare className="h-3.5 w-3.5" />, who: c.author?.full_name, text: <>commented{c.parent_id ? " (reply)" : ""}</>, note: c.body.length > 160 ? c.body.slice(0, 160) + "…" : c.body });
  ev.sort((a, b) => b.at.localeCompare(a.at));

  const block = (label: string, value?: string | null) => (
    <div><h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</h4><RichText text={value} className="text-[13.5px]" /></div>
  );
  const prop = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 py-1.5 text-[13px]"><dt className="muted shrink-0">{label}</dt><dd className="min-w-0 text-right">{value}</dd></div>
  );

  return (
    <div>
      <div className="mb-4">
        <p className="muted text-xs"><Link href="/issues" className="hover:underline">Issues</Link> / {t.project?.code} / <span className="font-mono">{t.key}</span></p>
        <div className="mt-1 flex flex-wrap items-start gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-semibold tracking-tight"><span className="mr-2 font-mono text-brand-600 dark:text-blue-400">{t.key}</span>{t.title}</h1>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={status} long />
          <SeverityBadge code={t.severity} label={sev?.label} />
          <PriorityBadge code={t.priority} />
          {t.reopen_count > 0 && <span className="badge bg-rose-50 text-rose-700 ring-rose-600/20">Reopened ×{t.reopen_count}</span>}
          {isOverdue(t.due_date, status) && <span className="badge bg-rose-600 text-white ring-rose-700"><AlertTriangle className="h-3 w-3" /> Overdue</span>}
          <span className="muted text-xs">Updated {timeAgo(t.updated_at)}</span>
        </div>
        <div className="mt-3">
          <WorkflowActions ticket={{ id: t.id, key: t.key, status, assignee_id: t.assignee_id }} transitions={allowed}
            canAssign={canAssign} canEdit={canEdit} isAdmin={isAdmin} people={people} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <Tabs tabs={[
            { id: "details", label: "Details", content: (
              <div className="space-y-5">
                {block("Description", t.description)}
                {block("Steps to reproduce", t.steps_to_reproduce)}
                <div className="grid gap-5 md:grid-cols-2">
                  {block("Expected result", t.expected_result)}
                  {block("Actual result", t.actual_result)}
                  {block("Root cause", t.root_cause)}
                  {block("Suggested fix", t.suggested_fix)}
                </div>
                {block("Additional notes", t.notes)}
                {(t.resolution || terminal) && block("Resolution details", t.resolution)}
              </div>
            ) },
            { id: "discussion", label: "Discussion", count: cs.length, content: (
              <Discussion ticket={{ id: t.id, key: t.key }} comments={cs} attachments={atts} meId={me.id}
                people={people.map((p) => ({ handle: p.handle, full_name: p.full_name }))} policy={settings.attachments} />
            ) },
            { id: "attachments", label: "Attachments", count: atts.length, content: atts.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                {atts.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                    <FileText className="h-4 w-4 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <a href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer" className="link block truncate font-mono text-[13px]">{a.file_name}</a>
                      <span className="muted text-xs">{ATTACHMENT_KINDS[a.kind as AttachmentKind] ?? a.kind} · {formatBytes(a.size_bytes)} · {a.uploader?.full_name} · {fmtDateTime(a.created_at)}{a.comment_id ? " · in discussion" : ""}</span>
                    </div>
                    <a href={`/api/attachments/${a.id}?download=1`} className="btn-secondary btn-sm"><Download className="h-3.5 w-3.5" /></a>
                  </li>
                ))}
              </ul>
            ) : <p className="muted text-sm">No attachments. Add evidence from the Discussion tab.</p> },
            { id: "activity", label: "Activity timeline", count: ev.length, content: (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-navy-700">
                {ev.map((e, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[29px] flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-navy-900 dark:ring-navy-700">{e.icon}</span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                      {e.who && <span className="font-medium">{e.who}</span>} <span className="flex flex-wrap items-center gap-1">{e.text}</span>
                      <span className="muted text-xs">· {fmtDateTime(e.at)}</span>
                    </div>
                    {e.note && <p className="muted mt-0.5 whitespace-pre-wrap text-xs">{e.note}</p>}
                  </li>
                ))}
              </ol>
            ) },
          ]} />
        </div>

        <aside className="space-y-4">
          <section className="card">
            <div className="card-h">Properties</div>
            <dl className="divide-y divide-slate-100 px-4 py-1 dark:divide-navy-800">
              {prop("Status", <StatusBadge status={status} />)}
              {prop("Project", <span>{t.project?.code} – {t.project?.name}</span>)}
              {prop("IP / Module", <span>{t.ip?.name ?? "—"}{t.module ? ` / ${t.module.name}` : ""}{t.submodule ? ` / ${t.submodule}` : ""}</span>)}
              {prop("Reported by", <Person name={t.reporter?.full_name} />)}
              {prop("Assigned to", <Person name={t.assignee?.full_name} />)}
              {prop("Bug type", bugType)}
              {prop("Category", category ?? "—")}
              {prop("Created", fmtDateTime(t.created_at))}
              {prop("Last updated", fmtDateTime(t.updated_at))}
              {prop("Due date", <span className={cn(isOverdue(t.due_date, status) && "font-medium text-rose-600")}>{fmtDate(t.due_date)}</span>)}
              {t.fixed_at && prop("Fixed", fmtDateTime(t.fixed_at))}
              {t.verified_at && prop("Verified", fmtDateTime(t.verified_at))}
              {t.closed_at && prop("Closed", fmtDateTime(t.closed_at))}
              {t.dup && prop("Duplicate of", <Link className="link font-mono" href={`/issues/${t.dup.key}`}>{t.dup.key}</Link>)}
            </dl>
          </section>
          <section className="card">
            <div className="card-h">Verification context</div>
            <dl className="divide-y divide-slate-100 px-4 py-1 font-mono text-xs dark:divide-navy-800">
              {prop("RTL revision", t.rtl_revision ?? "—")}
              {prop("Fixed in", t.fixed_in_revision ?? "—")}
              {prop("Test case", t.test_case ?? "—")}
              {prop("Seed", t.test_seed ?? "—")}
              {prop("Assertion ID", t.assertion_id ?? "—")}
              {prop("EDA tool", <span className="font-sans">{t.eda_tool ?? "—"}</span>)}
              {prop("Sim env", <span className="font-sans">{t.sim_environment ?? "—"}</span>)}
              {prop("Regression", <span className="font-sans">{t.regression_status ? REGRESSION_STATUS[t.regression_status as keyof typeof REGRESSION_STATUS] : "—"}</span>)}
            </dl>
          </section>
          <section className="card">
            <div className="card-h">People</div>
            <ul className="space-y-2 p-4 text-sm">
              {[t.reporter && { ...t.reporter, r: "Reporter" }, t.assignee && { ...t.assignee, r: "Assignee" }].filter(Boolean).map((p) => (
                <li key={(p as { r: string }).r} className="flex items-center gap-2">
                  <Avatar name={(p as { full_name: string }).full_name} size="h-7 w-7 text-[10px]" />
                  <div className="min-w-0"><p className="truncate font-medium">{(p as { full_name: string }).full_name}</p>
                    <p className="muted truncate text-xs">{(p as { r: string }).r} · {(p as { email: string }).email}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
