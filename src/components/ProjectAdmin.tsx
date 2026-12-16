"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Cpu, Boxes, Plus, Trash2 } from "lucide-react";
import { addIp, addModule, deleteNode, saveProject, setMember, updateIp } from "@/app/(app)/projects/actions";
import { Avatar } from "@/components/ui";

type Person = { id: string; full_name: string; role: string; active: boolean };

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => { setError(null); const r = await fn(); if (!r.ok) setError(r.error ?? "Failed"); else { after?.(); router.refresh(); } });
  return { pending, error, run };
}

export function ProjectForm({ people, project, onDone }: {
  people: Person[]; onDone?: () => void;
  project?: { id: string; code: string; name: string; description: string | null; lead_id: string | null; status: string };
}) {
  const { pending, error, run } = useAct();
  return (
    <form className="grid gap-3 md:grid-cols-2" action={(fd) => run(() => saveProject(project?.id ?? null, fd), onDone)}>
      <div><label className="label">Project code</label><input className="input font-mono uppercase" name="code" required defaultValue={project?.code} placeholder="USB2" /></div>
      <div><label className="label">Project name</label><input className="input" name="name" required defaultValue={project?.name} placeholder="USB 2.0 Controller" /></div>
      <div><label className="label">Project manager / lead</label>
        <select className="input" name="lead_id" defaultValue={project?.lead_id ?? ""}>
          <option value="">—</option>
          {people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select></div>
      <div><label className="label">Status</label>
        <select className="input" name="status" defaultValue={project?.status ?? "active"}>
          <option value="active">Active</option><option value="on_hold">On hold</option><option value="archived">Archived</option>
        </select></div>
      <div className="md:col-span-2"><label className="label">Description</label><textarea className="input" name="description" defaultValue={project?.description ?? ""} /></div>
      {error && <p className="text-sm text-rose-600 md:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 md:col-span-2">
        {onDone && <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>}
        <button className="btn-primary" disabled={pending}>{project ? "Save project" : "Create project"}</button>
      </div>
    </form>
  );
}

export function NewProjectButton({ people }: { people: Person[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New project</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 font-semibold">Create project</h3>
            <ProjectForm people={people} onDone={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}

export function IpTree({ projectId, ips, modules, counts, people, canManage }: {
  projectId: string; canManage: boolean; people: Person[];
  ips: { id: string; name: string; owner_id: string | null }[];
  modules: { id: string; name: string; ip_id: string }[];
  counts: Record<string, { open: number; total: number }>;
}) {
  const { pending, error, run } = useAct();
  const [ipName, setIpName] = useState("");
  const [modName, setModName] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(ips.map((i) => [i.id, true])));
  const name = (id: string | null) => people.find((p) => p.id === id)?.full_name;
  return (
    <div className="space-y-2">
      {ips.map((ip) => {
        const mods = modules.filter((m) => m.ip_id === ip.id);
        const c = counts[ip.id];
        return (
          <div key={ip.id} className="rounded-md border border-slate-200 dark:border-navy-700">
            <div className="flex items-center gap-2 px-3 py-2">
              <button onClick={() => setOpen({ ...open, [ip.id]: !open[ip.id] })}><ChevronRight className={`h-4 w-4 transition-transform ${open[ip.id] ? "rotate-90" : ""}`} /></button>
              <Cpu className="h-4 w-4 text-brand-600" />
              <a className="font-medium hover:underline" href={`/issues?ip=${ip.id}`}>{ip.name}</a>
              <span className="muted text-xs">{mods.length} modules · {c?.open ?? 0} open / {c?.total ?? 0} bugs</span>
              <span className="ml-auto flex items-center gap-2 text-xs">
                {canManage ? (
                  <select className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-xs dark:border-navy-700" value={ip.owner_id ?? ""}
                    onChange={(e) => run(() => updateIp(ip.id, { owner_id: e.target.value || null }))}>
                    <option value="">No owner</option>
                    {people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                ) : name(ip.owner_id) && <span className="muted">Owner: {name(ip.owner_id)}</span>}
                {canManage && <button title="Delete IP" onClick={() => confirm(`Delete IP "${ip.name}" and its modules?`) && run(() => deleteNode("ips", ip.id))}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" /></button>}
              </span>
            </div>
            {open[ip.id] && (
              <ul className="border-t border-slate-100 py-1 pl-10 pr-3 dark:border-navy-800">
                {mods.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 py-1 text-sm">
                    <Boxes className="h-3.5 w-3.5 text-slate-400" /> <a className="hover:underline" href={`/issues?module=${m.id}`}>{m.name}</a>
                    {canManage && <button className="ml-auto" title="Delete module" onClick={() => confirm(`Delete module "${m.name}"?`) && run(() => deleteNode("modules", m.id))}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" /></button>}
                  </li>
                ))}
                {mods.length === 0 && <li className="muted py-1 text-xs">No modules yet.</li>}
                {canManage && (
                  <li className="flex gap-2 py-1.5">
                    <input className="input py-1 text-xs" placeholder="New module name" value={modName[ip.id] ?? ""} onChange={(e) => setModName({ ...modName, [ip.id]: e.target.value })} />
                    <button className="btn-secondary btn-sm" disabled={pending} onClick={() => run(() => addModule(ip.id, modName[ip.id] ?? ""), () => setModName({ ...modName, [ip.id]: "" }))}>Add module</button>
                  </li>
                )}
              </ul>
            )}
          </div>
        );
      })}
      {ips.length === 0 && <p className="muted text-sm">No IPs configured yet.</p>}
      {canManage && (
        <div className="flex gap-2 pt-1">
          <input className="input" placeholder="New IP name (e.g. USB Protocol Layer, AES, I2C)" value={ipName} onChange={(e) => setIpName(e.target.value)} />
          <button className="btn-primary" disabled={pending} onClick={() => run(() => addIp(projectId, ipName, null), () => setIpName(""))}>Add IP</button>
        </div>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
    </div>
  );
}

export function Members({ projectId, members, people, canManage }: { projectId: string; members: string[]; people: Person[]; canManage: boolean }) {
  const { pending, error, run } = useAct();
  const [add, setAdd] = useState("");
  const inProject = people.filter((p) => members.includes(p.id));
  return (
    <div>
      <ul className="space-y-1.5">
        {inProject.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <Avatar name={p.full_name} /> <span className="flex-1">{p.full_name}</span>
            {canManage && <button className="muted text-xs hover:text-rose-600" onClick={() => run(() => setMember(projectId, p.id, false))}>Remove</button>}
          </li>
        ))}
        {inProject.length === 0 && <li className="muted text-sm">No members yet. (All active users can still view and raise bugs.)</li>}
      </ul>
      {canManage && (
        <div className="mt-3 flex gap-2">
          <select className="input py-1 text-xs" value={add} onChange={(e) => setAdd(e.target.value)}>
            <option value="">Add member…</option>
            {people.filter((p) => p.active && !members.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
          <button className="btn-secondary btn-sm" disabled={!add || pending} onClick={() => run(() => setMember(projectId, add, true), () => setAdd(""))}>Add</button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
    </div>
  );
}

export function EditProject({ people, project }: { people: Person[]; project: { id: string; code: string; name: string; description: string | null; lead_id: string | null; status: string } }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn-secondary" onClick={() => setOpen(true)}>Edit project</button>;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
      <div className="card w-full max-w-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-4 font-semibold">Edit {project.code}</h3>
        <ProjectForm people={people} project={project} onDone={() => setOpen(false)} />
      </div>
    </div>
  );
}
