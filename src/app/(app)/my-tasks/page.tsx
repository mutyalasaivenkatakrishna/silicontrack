import Link from "next/link";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TICKET_LIST_SELECT, type TicketRow } from "@/lib/queries";
import { PageHeader } from "@/components/ui";
import { TicketMiniList } from "@/components/TicketMiniList";
import { TERMINAL } from "@/lib/constants";

export const metadata = { title: "My Tasks" };
const terminal = `(${TERMINAL.join(",")})`;

export default async function MyTasks() {
  const me = await getProfile();
  const s = await createClient();
  const q = () => s.from("tickets").select(TICKET_LIST_SELECT);
  const [todo, doing, verify, info, reopened, overdue] = await Promise.all([
    q().eq("assignee_id", me.id).in("status", ["ASSIGNED", "OPEN", "NEW"]).order("severity_rank").order("due_date", { nullsFirst: false }),
    q().eq("assignee_id", me.id).in("status", ["IN_PROGRESS", "ON_HOLD"]).order("updated_at", { ascending: false }),
    q().eq("reporter_id", me.id).eq("status", "FIXED").order("updated_at"),
    q().or(`reporter_id.eq.${me.id},assignee_id.eq.${me.id}`).eq("status", "NEEDS_INFO").order("updated_at"),
    q().eq("assignee_id", me.id).eq("status", "REOPENED").order("updated_at"),
    q().or(`reporter_id.eq.${me.id},assignee_id.eq.${me.id}`).lt("due_date", new Date().toISOString().slice(0, 10)).not("status", "in", terminal).order("due_date"),
  ]);
  const r = (x: { data: unknown }) => (x.data ?? []) as TicketRow[];
  const groups = [
    { t: "Reopened – needs another fix", rows: r(reopened), e: "Nothing reopened." },
    { t: "To do (assigned to me)", rows: r(todo), e: "No new assignments." },
    { t: "In progress / on hold", rows: r(doing), e: "Nothing in progress." },
    { t: "Waiting for my verification (I reported, now fixed)", rows: r(verify), e: "No fixes waiting for you to verify." },
    { t: "Needs more information", rows: r(info), e: "No open information requests." },
    { t: "Overdue (reported or assigned)", rows: r(overdue), e: "Nothing overdue.", due: true },
  ];
  return (
    <>
      <PageHeader crumb="Workspace / My Tasks" title="My Tasks" actions={<Link className="btn-secondary" href="/issues?view=mine">All my issues</Link>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <section key={g.t} className="card overflow-hidden">
            <div className="card-h">{g.t} <span className="muted font-normal">{g.rows.length}</span></div>
            <TicketMiniList rows={g.rows} empty={g.e} showDue={g.due} />
          </section>
        ))}
      </div>
    </>
  );
}
