import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Empty } from "@/components/ui";
import { HBar, TrendLines, VBar } from "@/components/Charts";
import { ROLE_SHORT, type AppRole } from "@/lib/constants";
import { hours, type Report } from "@/lib/reports";

export const metadata = { title: "Reports & Analytics" };
const SEV_COLOR: Record<string, string> = { CRITICAL: "#dc2626", HIGH: "#ea580c", MEDIUM: "#ca8a04", LOW: "#64748b" };

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; project?: string }> }) {
  const sp = await searchParams;
  const lk = await getLookups();
  const s = await createClient();
  const d = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const { data, error } = await s.rpc("report_stats", { p_from: d(sp.from), p_to: d(sp.to), p_project: sp.project || null });
  const r = data as Report | null;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  const kpis = r ? [
    ["Total bugs", r.total], ["Open", r.open], ["Closed / resolved", r.closed], ["Overdue", r.overdue],
    ["Reopened", `${r.reopened_pct}%`], ["Avg resolution", hours(r.avg_resolution_h)], ["Avg verification", hours(r.avg_verification_h)],
  ] : [];

  return (
    <>
      <PageHeader crumb="Workspace / Reports" title="Reports & Analytics" actions={<>
        <a className="btn-secondary" href={`/api/export/report?${qs}&format=csv`}><Download className="h-4 w-4" /> CSV</a>
        <a className="btn-secondary" href={`/api/export/report?${qs}&format=xlsx`}><FileSpreadsheet className="h-4 w-4" /> Excel</a>
      </>} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-3" method="get">
        <div><label className="label">Raised from</label><input className="input" type="date" name="from" defaultValue={sp.from} /></div>
        <div><label className="label">Raised to</label><input className="input" type="date" name="to" defaultValue={sp.to} /></div>
        <div><label className="label">Project</label>
          <select className="input" name="project" defaultValue={sp.project ?? ""}>
            <option value="">All projects</option>
            {lk.projects.map((p) => <option key={p.id} value={p.id}>{p.code} – {p.name}</option>)}
          </select></div>
        <button className="btn-primary">Apply</button>
        <Link href="/reports" className="btn-secondary">Reset</Link>
      </form>
      {error || !r ? <div className="card"><Empty>Could not load report: {error?.message}</Empty></div> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {kpis.map(([k, v]) => (
              <div key={k as string} className="card p-3.5"><p className="muted text-[11px] font-medium uppercase tracking-wide">{k}</p><p className="mt-1.5 text-xl font-semibold tabular-nums">{v}</p></div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <section className="card xl:col-span-2"><div className="card-h">Monthly trend – raised vs closed</div><div className="p-3"><TrendLines data={r.monthly} x="month" /></div></section>
            <section className="card"><div className="card-h">Bug aging (open bugs)</div><div className="p-3"><VBar data={r.aging.map((a) => ({ ...a, color: "var(--series-2)" }))} /></div></section>
            <section className="card"><div className="card-h">Severity distribution</div><div className="p-3"><VBar data={r.by_severity.map((x) => ({ ...x, color: SEV_COLOR[x.code] }))} /></div></section>
            <section className="card"><div className="card-h">Project-wise distribution</div><div className="p-3"><HBar data={r.by_project} /></div></section>
            <section className="card"><div className="card-h">IP-wise distribution</div><div className="p-3"><HBar data={r.by_ip} color="var(--series-3)" /></div></section>
            <section className="card lg:col-span-2 xl:col-span-1"><div className="card-h">Bug type distribution</div><div className="p-3"><HBar data={r.by_type} color="var(--series-7)" /></div></section>
            <section className="card lg:col-span-2">
              <div className="card-h">Per-engineer summary</div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-navy-700">
                  <thead className="bg-slate-50 dark:bg-navy-800/50"><tr>
                    <th className="th">Engineer</th><th className="th">Role</th><th className="th text-right">Raised</th><th className="th text-right">Open assigned</th><th className="th text-right">Fixed</th><th className="th text-right">Closed</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {r.per_engineer.map((e) => (
                      <tr key={e.name}><td className="td font-medium">{e.name}</td><td className="td text-xs">{ROLE_SHORT[e.role as AppRole]}</td>
                        <td className="td text-right tabular-nums">{e.raised}</td><td className="td text-right tabular-nums">{e.assigned_open}</td>
                        <td className="td text-right tabular-nums">{e.fixed}</td><td className="td text-right tabular-nums">{e.closed}</td></tr>
                    ))}
                  </tbody>
                </table>
                {r.per_engineer.length === 0 && <Empty>No activity in this period.</Empty>}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
