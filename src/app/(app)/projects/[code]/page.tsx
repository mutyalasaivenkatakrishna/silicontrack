import Link from "next/link";
import { notFound } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Person } from "@/components/ui";
import { EditProject, IpTree, Members } from "@/components/ProjectAdmin";

export default async function ProjectPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const [me, lk] = await Promise.all([getProfile(), getLookups()]);
  const s = await createClient();
  const { data: p } = await s.from("projects").select("*").eq("code", code).maybeSingle();
  if (!p) notFound();
  const [{ data: counts }, { data: members }] = await Promise.all([
    s.rpc("ticket_counts"),
    s.from("project_members").select("user_id").eq("project_id", p.id),
  ]);
  type C = { project_id: string; ip_id: string | null; is_project_total: boolean; open_count: number; total_count: number };
  const cs = (counts ?? []) as C[];
  const ipCounts = Object.fromEntries(cs.filter((c) => !c.is_project_total && c.ip_id && c.project_id === p.id).map((c) => [c.ip_id!, { open: c.open_count, total: c.total_count }]));
  const tot = cs.find((c) => c.is_project_total && c.project_id === p.id);
  const canManage = me.role === "admin" || me.role === "lead";
  const ips = lk.ips.filter((i) => i.project_id === p.id);
  const { data: ipRows } = await s.from("ips").select("id,name,owner_id").eq("project_id", p.id).order("name");
  return (
    <>
      <PageHeader crumb={`Projects / ${p.code}`} title={p.name} actions={<>
        <Link className="btn-secondary" href={`/issues?project=${p.id}`}>View {tot?.total_count ?? 0} bugs</Link>
        {canManage && <EditProject people={lk.people} project={p} />}
      </>} />
      {p.description && <p className="muted -mt-2 mb-4 text-sm">{p.description}</p>}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <section className="card"><div className="card-h">IPs &amp; modules <span className="muted font-normal">{ips.length} IPs</span></div>
          <div className="p-4"><IpTree projectId={p.id} ips={ipRows ?? []} modules={lk.modules} counts={ipCounts} people={lk.people} canManage={canManage} /></div></section>
        <div className="space-y-4">
          <section className="card"><div className="card-h">Summary</div>
            <dl className="space-y-2 p-4 text-sm">
              <div className="flex justify-between"><dt className="muted">Lead</dt><dd><Person name={lk.people.find((x) => x.id === p.lead_id)?.full_name} /></dd></div>
              <div className="flex justify-between"><dt className="muted">Open bugs</dt><dd>{tot?.open_count ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="muted">Total bugs</dt><dd>{tot?.total_count ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="muted">Status</dt><dd className="capitalize">{p.status.replace("_", " ")}</dd></div>
            </dl></section>
          <section className="card"><div className="card-h">Members</div>
            <div className="p-4"><Members projectId={p.id} members={(members ?? []).map((m) => m.user_id)} people={lk.people} canManage={canManage} /></div></section>
        </div>
      </div>
    </>
  );
}
