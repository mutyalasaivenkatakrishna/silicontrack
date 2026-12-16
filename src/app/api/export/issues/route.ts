import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyIssueFilters, type IssueParams } from "@/lib/issueFilters";
import { fileResponse, toCsv, toXlsx } from "@/lib/exporter";
import { STATUS_LABELS, type TicketStatus } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const p = Object.fromEntries(req.nextUrl.searchParams) as IssueParams & { format?: string };
  const format = p.format === "xlsx" ? "xlsx" : "csv";
  const select = "key,title,status,severity,priority,bug_type,category,rtl_revision,fixed_in_revision,test_case,test_seed,assertion_id,eda_tool,regression_status,due_date,created_at,updated_at,fixed_at,verified_at,closed_at,reopen_count," +
    "project:projects(code),ip:ips(name),module:modules(name),reporter:profiles!tickets_reporter_id_fkey(full_name),assignee:profiles!tickets_assignee_id_fkey(full_name)";
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await applyIssueFilters(supabase.from("tickets").select(select), p, user.id).range(from, from + 999);
    if (error) return new Response(error.message, { status: 400 });
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const flat = rows.map((r) => {
    const x = r as Record<string, unknown> & { project?: { code: string }; ip?: { name: string }; module?: { name: string }; reporter?: { full_name: string }; assignee?: { full_name: string } };
    return { ...x, status: STATUS_LABELS[x.status as TicketStatus], project: x.project?.code, ip: x.ip?.name, module: x.module?.name, reporter: x.reporter?.full_name, assignee: x.assignee?.full_name };
  });
  const sheet = {
    name: "Issues",
    columns: [
      { header: "Bug ID", key: "key", width: 11 }, { header: "Title", key: "title", width: 50 }, { header: "Project", key: "project" },
      { header: "IP", key: "ip" }, { header: "Module", key: "module" }, { header: "Severity", key: "severity", width: 10 },
      { header: "Priority", key: "priority", width: 9 }, { header: "Status", key: "status", width: 24 }, { header: "Bug type", key: "bug_type" },
      { header: "Category", key: "category" }, { header: "Reported by", key: "reporter" }, { header: "Assigned to", key: "assignee" },
      { header: "RTL revision", key: "rtl_revision" }, { header: "Fixed in", key: "fixed_in_revision" }, { header: "Test case", key: "test_case", width: 28 },
      { header: "Seed", key: "test_seed" }, { header: "Assertion ID", key: "assertion_id" }, { header: "EDA tool", key: "eda_tool", width: 24 },
      { header: "Regression", key: "regression_status" }, { header: "Due date", key: "due_date" }, { header: "Created", key: "created_at", width: 22 },
      { header: "Last updated", key: "updated_at", width: 22 }, { header: "Fixed at", key: "fixed_at", width: 22 }, { header: "Verified at", key: "verified_at", width: 22 },
      { header: "Closed at", key: "closed_at", width: 22 }, { header: "Reopen count", key: "reopen_count", width: 8 },
    ],
    rows: flat,
  };
  const name = `silicontrack-issues-${new Date().toISOString().slice(0, 10)}`;
  return format === "csv" ? fileResponse(toCsv([sheet]), name, "csv") : fileResponse(await toXlsx([sheet]), name, "xlsx");
}
