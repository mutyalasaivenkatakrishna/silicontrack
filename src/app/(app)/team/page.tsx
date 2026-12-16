import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Avatar } from "@/components/ui";
import { ROLE_LABELS, TERMINAL, type AppRole } from "@/lib/constants";
import Link from "next/link";

export const metadata = { title: "Team Members" };

export default async function Team() {
  const me = await getProfile();
  const s = await createClient();
  const [{ data: people }, { data: open }] = await Promise.all([
    s.from("profiles").select("id,full_name,email,handle,role,team,active,created_at").order("full_name"),
    s.from("tickets").select("assignee_id").not("status", "in", `(${TERMINAL.join(",")})`).not("assignee_id", "is", null).limit(5000),
  ]);
  const load = new Map<string, number>();
  (open ?? []).forEach((t) => load.set(t.assignee_id!, (load.get(t.assignee_id!) ?? 0) + 1));
  return (
    <>
      <PageHeader crumb="Administration / Team Members" title="Team Members"
        actions={me.role === "admin" && <Link className="btn-primary" href="/admin?tab=users">Manage users</Link>} />
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-navy-700">
          <thead className="bg-slate-50 dark:bg-navy-800/50"><tr>
            <th className="th">Name</th><th className="th">Mention</th><th className="th">Role</th><th className="th">Team</th><th className="th">Email</th><th className="th">Open assigned</th><th className="th">Status</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
            {(people ?? []).map((p) => (
              <tr key={p.id}>
                <td className="td"><span className="flex items-center gap-2"><Avatar name={p.full_name} size="h-7 w-7 text-[10px]" /> <span className="font-medium">{p.full_name}</span></span></td>
                <td className="td font-mono text-xs">@{p.handle}</td>
                <td className="td text-xs">{ROLE_LABELS[p.role as AppRole]}</td>
                <td className="td muted text-xs">{p.team ?? "—"}</td>
                <td className="td muted text-xs">{p.email}</td>
                <td className="td"><Link className="link text-sm" href={`/issues?assignee=${p.id}&view=active`}>{load.get(p.id) ?? 0}</Link></td>
                <td className="td text-xs">{p.active ? <span className="text-emerald-600">Active</span> : <span className="text-slate-400">Deactivated</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
