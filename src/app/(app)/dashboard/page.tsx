import Link from "next/link";
import { AlertTriangle, Bug, CheckCircle2, CircleDot, Clock, FlaskConical, RotateCcw, Sparkles } from "lucide-react";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TICKET_LIST_SELECT, type TicketRow } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { TicketMiniList } from "@/components/TicketMiniList";
import { GroupedBar, HBar, TrendLines, VBar } from "@/components/Charts";
import { STATUS_SHORT, TERMINAL, type TicketStatus } from "@/lib/constants";

export const metadata = { title: "Dashboard" };

const SEV_COLOR: Record<string, string> = { CRITICAL: "#dc2626", HIGH: "#ea580c", MEDIUM: "#ca8a04", LOW: "#64748b" };
const terminal = `(${TERMINAL.join(",")})`;

type Stats = {
  total: number; open: number; new: number; assigned: number; in_progress: number; fixed: number; reopened: number;
  closed: number; critical: number; overdue: number;
  by_status: { name: TicketStatus; value: number }[];
  by_severity: { name: string; code: string; value: number }[];
  by_project: { name: string; open: number; closed: number }[];
  by_ip: { name: string; value: number }[];
  by_engineer: { name: string; value: number }[];
  trend: { week: string; raised: number; closed: number }[];
};

export default async function Dashboard() {
  const me = await getProfile();
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const list = () => supabase.from("tickets").select(TICKET_LIST_SELECT);

  const [stats, recent, mine, reported, critical, overdue, updated, verify, pendingRtl] = await Promise.all([
    supabase.rpc("dashboard_stats"),
    list().order("created_at", { ascending: false }).limit(6),
    list().eq("assignee_id", me.id).not("status", "in", terminal).order("updated_at", { ascending: false }).limit(6),
    list().eq("reporter_id", me.id).not("status", "in", terminal).order("updated_at", { ascending: false }).limit(6),
    list().or("severity.eq.CRITICAL,priority.eq.P0,severity.eq.HIGH").not("status", "in", terminal).order("created_at", { ascending: false }).limit(6),
    list().lt("due_date", today).not("status", "in", terminal).order("due_date").limit(6),
    list().order("updated_at", { ascending: false }).limit(6),
    list().eq("status", "FIXED").order("updated_at", { ascending: false }).limit(6),
    list().in("status", ["ASSIGNED", "REOPENED", "NEEDS_INFO"]).order("updated_at").limit(6),
  ]);
  const s = (stats.data ?? {}) as Stats;
  const rows = (r: { data: unknown }) => (r.data ?? []) as TicketRow[];

  const cards = [
    { label: "Total Bugs", value: s.total, icon: Bug, href: "/issues?view=all", tone: "text-slate-700 dark:text-slate-200" },
    { label: "Open Bugs", value: s.open, icon: CircleDot, href: "/issues?view=active", tone: "text-blue-600" },
    { label: "New", value: s.new, icon: Sparkles, href: "/issues?status=OPEN", tone: "text-sky-600" },
    { label: "In Progress", value: s.in_progress, icon: Clock, href: "/issues?status=IN_PROGRESS", tone: "text-amber-600" },
    { label: "Ready for Verification", value: s.fixed, icon: FlaskConical, href: "/issues?view=verification", tone: "text-violet-600" },
    { label: "Reopened", value: s.reopened, icon: RotateCcw, href: "/issues?view=reopened", tone: "text-rose-600" },
    { label: "Closed", value: s.closed, icon: CheckCircle2, href: "/issues?view=closed", tone: "text-emerald-600" },
    { label: "Critical (open)", value: s.critical, icon: AlertTriangle, href: "/issues?view=critical", tone: "text-red-600" },
  ];

  const sections: { title: string; rows: TicketRow[]; empty: string; href: string; due?: boolean }[] = [
    { title: "My Assigned Bugs", rows: rows(mine), empty: "Nothing assigned to you. 🎉", href: "/issues?view=assigned" },
    { title: "Bugs Waiting for Verification", rows: rows(verify), empty: "No fixes waiting for verification.", href: "/issues?view=verification" },
    { title: "Critical and High-Priority Issues", rows: rows(critical), empty: "No open critical or high issues.", href: "/issues?view=critical" },
    { title: "Overdue Issues", rows: rows(overdue), empty: "No overdue issues.", href: "/issues?view=overdue", due: true },
    { title: "Recently Raised Bugs", rows: rows(recent), empty: "No bugs raised yet.", href: "/issues?sort=created_at" },
    { title: "My Reported Bugs", rows: rows(reported), empty: "You have no open reported bugs.", href: "/issues?view=reported" },
    { title: "Bugs Pending RTL Designer Response", rows: rows(pendingRtl), empty: "Nothing waiting on designers.", href: "/issues?status=ASSIGNED,REOPENED,NEEDS_INFO" },
    { title: "Recently Updated Tickets", rows: rows(updated), empty: "No activity yet.", href: "/issues?view=updated" },
  ];

  return (
    <>
      <PageHeader crumb="Engineering workspace / Overview" title={`Welcome back, ${me.full_name.split(" ")[0]}`}
        actions={<Link href="/issues/new" className="btn-primary"><Bug className="h-4 w-4" /> Raise a Bug</Link>} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card group p-3.5 hover:border-brand-500/50">
            <div className="flex items-center justify-between">
              <span className="muted text-[11px] font-medium uppercase tracking-wide">{c.label}</span>
              <c.icon className={`h-4 w-4 ${c.tone}`} />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{c.value ?? 0}</p>
          </Link>
        ))}
      </div>

      {s.overdue > 0 && (
        <Link href="/issues?view=overdue" className="mt-3 flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4" /> {s.overdue} open {s.overdue === 1 ? "issue is" : "issues are"} past the due date.
        </Link>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        {sections.map((sec) => (
          <section key={sec.title} className="card overflow-hidden">
            <div className="card-h">
              <span>{sec.title} <span className="muted ml-1 font-normal">({sec.rows.length}{sec.rows.length === 6 ? "+" : ""})</span></span>
              <Link href={sec.href} className="link text-xs font-normal">View all</Link>
            </div>
            <TicketMiniList rows={sec.rows} empty={sec.empty} showDue={sec.due} />
          </section>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <section className="card xl:col-span-2"><div className="card-h">Bugs raised vs closed (last 12 weeks)</div>
          <div className="p-3"><TrendLines data={s.trend ?? []} x="week" /></div></section>
        <section className="card"><div className="card-h">Bug status distribution</div>
          <div className="p-3"><HBar data={(s.by_status ?? []).map((d) => ({ name: STATUS_SHORT[d.name] ?? d.name, value: d.value }))} /></div></section>
        <section className="card"><div className="card-h">Bugs by severity</div>
          <div className="p-3"><VBar data={(s.by_severity ?? []).map((d) => ({ name: d.name, value: d.value, color: SEV_COLOR[d.code] }))} /></div></section>
        <section className="card"><div className="card-h">Bugs by project</div>
          <div className="p-3"><GroupedBar data={s.by_project ?? []} a={{ key: "open", label: "Open" }} b={{ key: "closed", label: "Closed" }} /></div></section>
        <section className="card"><div className="card-h">Open bugs by IP / module</div>
          <div className="p-3"><HBar data={s.by_ip ?? []} color="var(--series-3)" /></div></section>
        <section className="card lg:col-span-2 xl:col-span-3"><div className="card-h">Open bugs per engineer (assignee)</div>
          <div className="p-3"><HBar data={s.by_engineer ?? []} color="var(--series-7)" /></div></section>
      </div>
    </>
  );
}
