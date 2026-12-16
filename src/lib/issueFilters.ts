import { TERMINAL, STATUSES } from "@/lib/constants";
import { safeSearch } from "@/lib/utils";

export type IssueParams = {
  q?: string; view?: string; project?: string; ip?: string; module?: string; severity?: string; priority?: string;
  status?: string; reporter?: string; assignee?: string; from?: string; to?: string; type?: string;
  sort?: string; dir?: string; page?: string;
};

export const QUICK_VIEWS: { key: string; label: string }[] = [
  { key: "all", label: "All Issues" },
  { key: "mine", label: "My Issues" },
  { key: "reported", label: "Reported by Me" },
  { key: "assigned", label: "Assigned to Me" },
  { key: "active", label: "Active Issues" },
  { key: "critical", label: "Critical Issues" },
  { key: "updated", label: "Recently Updated" },
  { key: "verification", label: "Pending Verification" },
  { key: "overdue", label: "Overdue" },
  { key: "closed", label: "Closed Issues" },
  { key: "reopened", label: "Reopened Issues" },
];

export const SORTABLE = ["key", "title", "severity", "priority", "status", "created_at", "updated_at", "due_date"] as const;

const terminal = `(${TERMINAL.join(",")})`;
const uuid = /^[0-9a-f-]{36}$/i;
const date = /^\d{4}-\d{2}-\d{2}$/;

// Minimal structural type for the PostgREST filter builder methods we use.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = any;

export function applyIssueFilters(query: Q, p: IssueParams, meId: string): Q {
  let q = query;
  switch (p.view) {
    case "mine": q = q.or(`reporter_id.eq.${meId},assignee_id.eq.${meId}`); break;
    case "reported": q = q.eq("reporter_id", meId); break;
    case "assigned": q = q.eq("assignee_id", meId).not("status", "in", terminal); break;
    case "active": q = q.not("status", "in", terminal); break;
    case "critical": q = q.or("severity.eq.CRITICAL,priority.eq.P0").not("status", "in", terminal); break;
    case "updated": q = q.gte("updated_at", new Date(Date.now() - 7 * 864e5).toISOString()); break;
    case "verification": q = q.eq("status", "FIXED"); break;
    case "overdue": q = q.lt("due_date", new Date().toISOString().slice(0, 10)).not("status", "in", terminal); break;
    case "closed": q = q.in("status", TERMINAL); break;
    case "reopened": q = q.or("status.eq.REOPENED,reopen_count.gt.0"); break;
  }
  const search = safeSearch(p.q ?? "");
  if (search) {
    const m = search.match(/^(?:bug-?)?(\d{1,7})$/i);
    if (m) q = q.eq("number", Number(m[1]));
    else {
      const words = search.split(/\s+/).filter(Boolean).join(" & ");
      q = q.or(`title.ilike.*${search}*,test_case.ilike.*${search}*,assertion_id.ilike.*${search}*,fts.fts(english).${words}`);
    }
  }
  if (p.project && uuid.test(p.project)) q = q.eq("project_id", p.project);
  if (p.ip && uuid.test(p.ip)) q = q.eq("ip_id", p.ip);
  if (p.module && uuid.test(p.module)) q = q.eq("module_id", p.module);
  if (p.severity) q = q.in("severity", p.severity.split(",").map((s) => s.replace(/[^A-Z0-9_]/g, "")));
  if (p.priority) q = q.in("priority", p.priority.split(",").map((s) => s.replace(/[^A-Z0-9_]/g, "")));
  if (p.type) q = q.eq("bug_type", p.type.replace(/[^A-Z0-9_]/g, ""));
  if (p.status) {
    const st = p.status.split(",").filter((s) => (STATUSES as string[]).includes(s));
    if (st.length) q = q.in("status", st);
  }
  if (p.reporter && uuid.test(p.reporter)) q = q.eq("reporter_id", p.reporter);
  if (p.assignee === "none") q = q.is("assignee_id", null);
  else if (p.assignee && uuid.test(p.assignee)) q = q.eq("assignee_id", p.assignee);
  if (p.from && date.test(p.from)) q = q.gte("created_at", p.from);
  if (p.to && date.test(p.to)) q = q.lt("created_at", new Date(new Date(p.to).getTime() + 864e5).toISOString().slice(0, 10));

  const sort = (SORTABLE as readonly string[]).includes(p.sort ?? "") ? p.sort! : p.view === "updated" ? "updated_at" : "number";
  const col = sort === "key" ? "number" : sort === "severity" ? "severity_rank" : sort;
  const asc = p.dir ? p.dir === "asc" : ["severity_rank", "priority", "due_date"].includes(col);
  return q.order(col, { ascending: asc, nullsFirst: false }).order("number", { ascending: false });
}
