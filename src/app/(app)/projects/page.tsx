import Link from "next/link";
import { FolderTree } from "lucide-react";
import { getProfile, isLeadOrAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { PageHeader, Person } from "@/components/ui";
import { NewProjectButton } from "@/components/ProjectAdmin";

export const metadata = { title: "Projects" };

export default async function Projects() {
  const [me, lk] = await Promise.all([getProfile(), getLookups()]);
  const s = await createClient();
  const { data: counts } = await s.rpc("ticket_counts");
  const total = new Map((counts ?? []).filter((c: { is_project_total: boolean }) => c.is_project_total).map((c: { project_id: string; open_count: number; total_count: number }) => [c.project_id, c]));
  const { data: projects } = await s.from("projects").select("*, members:project_members(count)").order("status").order("code");
  return (
    <>
      <PageHeader crumb="Workspace / Projects" title="Projects" actions={isLeadOrAdmin(me) && <NewProjectButton people={lk.people} />} />
      <p className="muted -mt-3 mb-4 text-xs">Hierarchy: KYROS Semi → Project → IP → Module → Bug tickets</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(projects ?? []).map((p) => {
          const c = total.get(p.id) as { open_count: number; total_count: number } | undefined;
          const ips = lk.ips.filter((i) => i.project_id === p.id);
          return (
            <Link key={p.id} href={`/projects/${p.code}`} className="card block p-4 hover:border-brand-500/50">
              <div className="flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-brand-600" />
                <span className="font-mono text-xs font-semibold text-brand-600 dark:text-blue-400">{p.code}</span>
                {p.status !== "active" && <span className="badge bg-slate-100 text-slate-600 ring-slate-300">{p.status.replace("_", " ")}</span>}
              </div>
              <h3 className="mt-1 font-semibold">{p.name}</h3>
              {p.description && <p className="muted mt-0.5 line-clamp-2 text-xs">{p.description}</p>}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded bg-slate-50 py-1.5 dark:bg-navy-800"><p className="text-lg font-semibold">{c?.open_count ?? 0}</p><p className="muted text-[10px] uppercase">Open</p></div>
                <div className="rounded bg-slate-50 py-1.5 dark:bg-navy-800"><p className="text-lg font-semibold">{c?.total_count ?? 0}</p><p className="muted text-[10px] uppercase">Total</p></div>
                <div className="rounded bg-slate-50 py-1.5 dark:bg-navy-800"><p className="text-lg font-semibold">{ips.length}</p><p className="muted text-[10px] uppercase">IPs</p></div>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <Person name={lk.people.find((x) => x.id === p.lead_id)?.full_name} />
                <span className="muted">{(p.members as { count: number }[])[0]?.count ?? 0} members</span>
              </div>
            </Link>
          );
        })}
        {(projects ?? []).length === 0 && <div className="card muted p-6 text-sm">No projects yet.{isLeadOrAdmin(me) ? " Create the first one." : " Ask a Lead or Admin to create one."}</div>}
      </div>
    </>
  );
}
