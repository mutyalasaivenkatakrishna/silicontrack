import Link from "next/link";
import { ArrowDown, ArrowUp, Bug, Download, FileSpreadsheet } from "lucide-react";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { TICKET_LIST_SELECT, type TicketRow } from "@/lib/queries";
import { applyIssueFilters, QUICK_VIEWS, type IssueParams } from "@/lib/issueFilters";
import { PAGE_SIZE, STATUSES, STATUS_SHORT } from "@/lib/constants";
import { PageHeader, Person, PriorityBadge, SeverityBadge, StatusBadge, Empty } from "@/components/ui";
import { cn, fmtDate, isOverdue, timeAgo } from "@/lib/utils";

export const metadata = { title: "Issues" };

const COLUMNS: { key: string; label: string; sort?: string }[] = [
  { key: "key", label: "Bug ID", sort: "key" },
  { key: "title", label: "Title", sort: "title" },
  { key: "project", label: "Project" },
  { key: "ip", label: "IP / Module" },
  { key: "severity", label: "Severity", sort: "severity" },
  { key: "priority", label: "Priority", sort: "priority" },
  { key: "status", label: "Status", sort: "status" },
  { key: "reporter", label: "Reported By" },
  { key: "assignee", label: "Assigned To" },
  { key: "created", label: "Created", sort: "created_at" },
  { key: "updated", label: "Last Updated", sort: "updated_at" },
  { key: "due", label: "Due", sort: "due_date" },
];

export default async function IssuesPage({ searchParams }: { searchParams: Promise<IssueParams> }) {
  const p = await searchParams;
  const me = await getProfile();
  const lk = await getLookups();
  const supabase = await createClient();
  const page = Math.max(1, Number(p.page) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const base = supabase.from("tickets").select(TICKET_LIST_SELECT, { count: "exact" });
  const { data, count, error } = await applyIssueFilters(base, p, me.id).range(from, from + PAGE_SIZE - 1);
  const rows = (data ?? []) as TicketRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (patch: Partial<IssueParams>) => {
    const sp = new URLSearchParams();
    Object.entries({ ...p, ...patch }).forEach(([k, v]) => v && sp.set(k, String(v)));
    return `/issues?${sp.toString()}`;
  };
  const view = p.view ?? "all";
  const exportQs = new URLSearchParams(Object.entries(p).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const projName = new Map(lk.projects.map((x) => [x.id, x.code]));

  return (
    <>
      <PageHeader crumb="Workspace / Issues" title="All Issues" actions={<>
        <a className="btn-secondary" href={`/api/export/issues?${exportQs}&format=csv`}><Download className="h-4 w-4" /> CSV</a>
        <a className="btn-secondary" href={`/api/export/issues?${exportQs}&format=xlsx`}><FileSpreadsheet className="h-4 w-4" /> Excel</a>
        <Link className="btn-primary" href="/issues/new"><Bug className="h-4 w-4" /> Raise a Bug</Link>
      </>} />

      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-700">
        {QUICK_VIEWS.map((v) => (
          <Link key={v.key} href={href({ view: v.key === "all" ? undefined : v.key, page: undefined })}
            className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium",
              view === v.key ? "border-brand-600 text-brand-600 dark:text-blue-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200")}>
            {v.label}
          </Link>
        ))}
      </div>

      <form className="card mb-3 grid grid-cols-2 gap-2 p-3 md:grid-cols-4 xl:grid-cols-8" method="get">
        {p.view && <input type="hidden" name="view" value={p.view} />}
        <input className="input col-span-2" name="q" defaultValue={p.q} placeholder="Search title, BUG-ID, testcase, assertion…" />
        <select className="input" name="project" defaultValue={p.project ?? ""}>
          <option value="">All projects</option>
          {lk.projects.map((x) => <option key={x.id} value={x.id}>{x.code} – {x.name}</option>)}
        </select>
        <select className="input" name="ip" defaultValue={p.ip ?? ""}>
          <option value="">All IPs</option>
          {lk.ips.map((x) => <option key={x.id} value={x.id}>{projName.get(x.project_id)} / {x.name}</option>)}
        </select>
        <select className="input" name="severity" defaultValue={p.severity ?? ""}>
          <option value="">Any severity</option>
          {lk.severities.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
        </select>
        <select className="input" name="priority" defaultValue={p.priority ?? ""}>
          <option value="">Any priority</option>
          {lk.priorities.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
        </select>
        <select className="input" name="status" defaultValue={p.status ?? ""}>
          <option value="">Any status</option>
          {STATUSES.map((x) => <option key={x} value={x}>{STATUS_SHORT[x]}</option>)}
        </select>
        <select className="input" name="type" defaultValue={p.type ?? ""}>
          <option value="">Any bug type</option>
          {lk.bugTypes.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
        </select>
        <select className="input" name="reporter" defaultValue={p.reporter ?? ""}>
          <option value="">Any reporter</option>
          {lk.people.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
        </select>
        <select className="input" name="assignee" defaultValue={p.assignee ?? ""}>
          <option value="">Any assignee</option>
          <option value="none">Unassigned</option>
          {lk.people.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
        </select>
        <label className="flex items-center gap-1 text-xs"><span className="muted w-10">From</span><input className="input" type="date" name="from" defaultValue={p.from} /></label>
        <label className="flex items-center gap-1 text-xs"><span className="muted w-10">To</span><input className="input" type="date" name="to" defaultValue={p.to} /></label>
        <div className="col-span-2 flex gap-2 md:col-span-2 xl:col-span-2">
          <button className="btn-primary flex-1">Apply filters</button>
          <Link href="/issues" className="btn-secondary">Reset</Link>
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-navy-700">
            <thead className="bg-slate-50 dark:bg-navy-800/50">
              <tr>
                {COLUMNS.map((c) => {
                  const activeSort = c.sort && (p.sort ?? "key") === c.sort;
                  const nextDir = activeSort && p.dir !== "asc" ? "asc" : "desc";
                  return (
                    <th key={c.key} className="th">
                      {c.sort ? (
                        <Link href={href({ sort: c.sort, dir: nextDir, page: undefined })} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                          {c.label}
                          {activeSort && (p.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                        </Link>
                      ) : c.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                  <td className="td"><Link href={`/issues/${t.key}`} className="font-mono text-xs font-semibold text-brand-600 hover:underline dark:text-blue-400">{t.key}</Link></td>
                  <td className="td max-w-[340px]"><Link href={`/issues/${t.key}`} className="block truncate font-medium hover:underline" title={t.title}>{t.title}</Link></td>
                  <td className="td text-xs">{t.project?.code}</td>
                  <td className="td max-w-[200px] truncate text-xs">{t.ip?.name ?? "—"}{t.module ? <span className="muted"> / {t.module.name}</span> : null}</td>
                  <td className="td"><SeverityBadge code={t.severity} /></td>
                  <td className="td"><PriorityBadge code={t.priority} /></td>
                  <td className="td"><StatusBadge status={t.status} /></td>
                  <td className="td text-xs"><Person name={t.reporter?.full_name} /></td>
                  <td className="td text-xs"><Person name={t.assignee?.full_name} /></td>
                  <td className="td muted text-xs">{fmtDate(t.created_at)}</td>
                  <td className="td muted text-xs">{timeAgo(t.updated_at)}</td>
                  <td className={cn("td text-xs", isOverdue(t.due_date, t.status) ? "font-medium text-rose-600" : "muted")}>{fmtDate(t.due_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {error && <Empty>Could not load issues: {error.message}</Empty>}
          {!error && rows.length === 0 && <Empty>No issues match these filters.</Empty>}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs dark:border-navy-700">
          <span className="muted">{total === 0 ? "0 results" : `${from + 1}–${Math.min(from + PAGE_SIZE, total)} of ${total}`}</span>
          <div className="flex gap-1">
            {page > 1 && <Link className="btn-secondary btn-sm" href={href({ page: String(page - 1) })}>Previous</Link>}
            <span className="muted px-2 py-1">Page {page} / {pages}</span>
            {page < pages && <Link className="btn-secondary btn-sm" href={href({ page: String(page + 1) })}>Next</Link>}
          </div>
        </div>
      </div>
    </>
  );
}
