import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fileResponse, toCsv, toXlsx, type Sheet } from "@/lib/exporter";
import { hours, type Report } from "@/lib/reports";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const sp = req.nextUrl.searchParams;
  const d = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const proj = sp.get("project");
  const { data, error } = await supabase.rpc("report_stats", {
    p_from: d(sp.get("from")), p_to: d(sp.get("to")), p_project: proj && /^[0-9a-f-]{36}$/i.test(proj) ? proj : null,
  });
  if (error) return new Response(error.message, { status: 400 });
  const r = data as Report;
  const nv = [{ header: "Name", key: "name", width: 28 }, { header: "Bugs", key: "value", width: 10 }];
  const sheets: Sheet[] = [
    { name: "Summary", columns: [{ header: "Metric", key: "k", width: 32 }, { header: "Value", key: "v", width: 16 }], rows: [
      { k: "Total bugs", v: r.total }, { k: "Open", v: r.open }, { k: "Closed / resolved", v: r.closed }, { k: "Overdue", v: r.overdue },
      { k: "Reopened %", v: r.reopened_pct }, { k: "Avg resolution time (raised → fixed)", v: hours(r.avg_resolution_h) },
      { k: "Avg verification time (fixed → verified)", v: hours(r.avg_verification_h) },
      { k: "Period", v: `${d(sp.get("from")) ?? "start"} → ${d(sp.get("to")) ?? "today"}` },
    ] },
    { name: "Per engineer", columns: [{ header: "Engineer", key: "name", width: 28 }, { header: "Role", key: "role" }, { header: "Raised", key: "raised" },
      { header: "Open assigned", key: "assigned_open" }, { header: "Fixed", key: "fixed" }, { header: "Closed", key: "closed" }], rows: r.per_engineer },
    { name: "Monthly trend", columns: [{ header: "Month", key: "month" }, { header: "Raised", key: "raised" }, { header: "Closed", key: "closed" }], rows: r.monthly },
    { name: "By severity", columns: nv, rows: r.by_severity },
    { name: "By project", columns: nv, rows: r.by_project },
    { name: "By IP", columns: nv, rows: r.by_ip },
    { name: "By bug type", columns: nv, rows: r.by_type },
    { name: "Aging (open bugs)", columns: nv, rows: r.aging },
  ];
  const name = `silicontrack-report-${new Date().toISOString().slice(0, 10)}`;
  return sp.get("format") === "xlsx" ? fileResponse(await toXlsx(sheets), name, "xlsx") : fileResponse(toCsv(sheets), name, "csv");
}
