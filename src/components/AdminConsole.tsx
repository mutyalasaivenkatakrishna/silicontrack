"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  bulkAllow, deleteTransition, removeAllowed, saveLookup, saveSetting, saveTransition, upsertAllowed,
} from "@/app/(app)/admin/actions";
import { ROLES, ROLE_LABELS, ROLE_SHORT, STATUSES, STATUS_SHORT, type AppRole } from "@/lib/constants";
import { StatusBadge } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; message?: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? (r.message ? { message: r.message } : null) : { error: r.error });
      if (r.ok) { after?.(); router.refresh(); }
    });
  const Msg = () => msg ? <p className={`text-sm ${msg.error ? "text-rose-600" : "text-emerald-600"}`}>{msg.error ?? msg.message}</p> : null;
  return { pending, run, Msg };
}

// ------------------------------------------------------------------ Users
export type AllowedRow = { email: string; role: AppRole; full_name: string | null; team: string | null; active: boolean; created_at: string; registered: boolean; last_seen_at: string | null };

export function UsersAdmin({ rows }: { rows: AllowedRow[] }) {
  const { pending, run, Msg } = useAct();
  const [bulk, setBulk] = useState("");
  const [defRole, setDefRole] = useState<AppRole>("dv_engineer");
  const [filter, setFilter] = useState("");
  const shown = rows.filter((r) => !filter || `${r.email} ${r.full_name} ${r.team}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="rounded-md border border-slate-200 p-4 dark:border-navy-700">
          <h3 className="text-sm font-semibold">Add company emails to the allowlist</h3>
          <p className="muted mb-2 text-xs">One per line: <code>email, role, Full Name, Team</code>. Role, name and team are optional. Roles: {ROLES.join(", ")}.</p>
          <textarea className="input min-h-28 font-mono text-xs" value={bulk} onChange={(e) => setBulk(e.target.value)}
            placeholder={"ravi.k@kyros-semi.com, rtl_engineer, Ravi Kumar, RTL Design\nanita.s@kyros-semi.com, dv_engineer, Anita S, SoC Verification\nlead@kyros-semi.com, lead"} />
          <div className="mt-2 flex items-center gap-2">
            <span className="muted text-xs">Default role</span>
            <select className="input w-auto py-1 text-xs" value={defRole} onChange={(e) => setDefRole(e.target.value as AppRole)}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <button className="btn-primary btn-sm ml-auto" disabled={pending || !bulk.trim()} onClick={() => run(() => bulkAllow(bulk, defRole), () => setBulk(""))}>Add to allowlist</button>
          </div>
        </div>
        <div className="rounded-md border border-slate-200 p-4 text-xs leading-relaxed dark:border-navy-700">
          <h3 className="mb-1 text-sm font-semibold">How access works</h3>
          <ol className="muted list-decimal space-y-1 pl-4">
            <li>Add the engineer&apos;s company email here with a role.</li>
            <li>They open SiliconTrack → <b>Activate your account</b>, set a password and confirm the verification email.</li>
            <li>Emails not on this list cannot register or sign in.</li>
            <li>Deactivate to revoke access instantly. History is kept; accounts are never deleted.</li>
          </ol>
        </div>
      </div>
      <Msg />
      <div className="flex items-center gap-2">
        <input className="input max-w-xs" placeholder="Filter users…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <span className="muted text-xs">{rows.length} allowlisted · {rows.filter((r) => r.registered).length} activated · {rows.filter((r) => r.active).length} active</span>
      </div>
      <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-navy-700">
        <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-navy-700">
          <thead className="bg-slate-50 dark:bg-navy-800/50"><tr>
            <th className="th">Email</th><th className="th">Name</th><th className="th">Team</th><th className="th">Role</th><th className="th">Account</th><th className="th">Access</th><th className="th" />
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
            {shown.map((r) => (
              <tr key={r.email}>
                <td className="td font-mono text-xs">{r.email}</td>
                <td className="td">{r.full_name ?? "—"}</td>
                <td className="td">
                  <input className="w-36 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs hover:border-slate-300 dark:hover:border-navy-700" defaultValue={r.team ?? ""}
                    onBlur={(e) => e.target.value !== (r.team ?? "") && run(() => upsertAllowed({ ...r, full_name: r.full_name ?? undefined, team: e.target.value }))} />
                </td>
                <td className="td">
                  <select className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-xs dark:border-navy-700" value={r.role}
                    onChange={(e) => run(() => upsertAllowed({ ...r, full_name: r.full_name ?? undefined, team: r.team ?? undefined, role: e.target.value }))}>
                    {ROLES.map((x) => <option key={x} value={x}>{ROLE_LABELS[x]}</option>)}
                  </select>
                </td>
                <td className="td text-xs">{r.registered ? <span className="text-emerald-600">Activated{r.last_seen_at ? "" : ""}</span> : <span className="muted">Invited (not yet activated)</span>}</td>
                <td className="td">
                  <button className={`badge ${r.active ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-slate-100 text-slate-500 ring-slate-300"}`}
                    onClick={() => (r.active ? confirm(`Deactivate ${r.email}? They will lose access immediately.`) : true) && run(() => upsertAllowed({ ...r, full_name: r.full_name ?? undefined, team: r.team ?? undefined, active: !r.active }))}>
                    {r.active ? "Active – click to deactivate" : "Deactivated – click to activate"}
                  </button>
                </td>
                <td className="td">
                  {!r.registered && <button title="Remove invitation" onClick={() => confirm(`Remove ${r.email} from the allowlist?`) && run(() => removeAllowed(r.email))}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Workflow
export type TransitionRow = { id: number; from_status: string; to_status: string; allowed_roles: AppRole[]; relation: string; requires_comment: boolean };
const REL: Record<string, string> = { any: "Anyone with role", assignee: "Assignee only", reporter: "Reporter only", party: "Reporter or assignee" };

export function WorkflowAdmin({ rows }: { rows: TransitionRow[] }) {
  const { pending, run, Msg } = useAct();
  const [draft, setDraft] = useState({ from_status: "OPEN", to_status: "IN_PROGRESS", allowed_roles: ["lead"] as string[], relation: "any", requires_comment: false });
  const sorted = [...rows].sort((a, b) => STATUSES.indexOf(a.from_status as never) - STATUSES.indexOf(b.from_status as never) || STATUSES.indexOf(a.to_status as never) - STATUSES.indexOf(b.to_status as never));
  const roleToggles = (sel: string[], on: (r: string[]) => void) => (
    <div className="flex flex-wrap gap-1">
      {ROLES.filter((r) => r !== "admin").map((r) => (
        <button key={r} type="button" onClick={() => on(sel.includes(r) ? sel.filter((x) => x !== r) : [...sel, r])}
          className={`badge ${sel.includes(r) ? "bg-brand-600 text-white ring-brand-600" : "bg-transparent text-slate-500 ring-slate-300 dark:ring-navy-700"}`}>{ROLE_SHORT[r]}</button>
      ))}
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="muted text-xs">Admins can always make any transition (override). Leads ignore the &quot;who&quot; restriction. Assigning a bug is done with the Assign button and moves NEW/OPEN → ASSIGNED automatically.</p>
      <div className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 p-3 dark:border-navy-700">
        <div><label className="label">From</label><select className="input py-1 text-xs" value={draft.from_status} onChange={(e) => setDraft({ ...draft, from_status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_SHORT[s]}</option>)}</select></div>
        <div><label className="label">To</label><select className="input py-1 text-xs" value={draft.to_status} onChange={(e) => setDraft({ ...draft, to_status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_SHORT[s]}</option>)}</select></div>
        <div><label className="label">Roles</label>{roleToggles(draft.allowed_roles, (r) => setDraft({ ...draft, allowed_roles: r }))}</div>
        <div><label className="label">Who</label><select className="input py-1 text-xs" value={draft.relation} onChange={(e) => setDraft({ ...draft, relation: e.target.value })}>{Object.entries(REL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <label className="flex items-center gap-1 pb-1.5 text-xs"><input type="checkbox" checked={draft.requires_comment} onChange={(e) => setDraft({ ...draft, requires_comment: e.target.checked })} /> Comment required</label>
        <button className="btn-primary btn-sm" disabled={pending} onClick={() => run(() => saveTransition(draft))}>Add / update rule</button>
      </div>
      <Msg />
      <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-navy-700">
        <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-navy-700">
          <thead className="bg-slate-50 dark:bg-navy-800/50"><tr><th className="th">From</th><th className="th">To</th><th className="th">Allowed roles</th><th className="th">Who</th><th className="th">Comment</th><th className="th" /></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
            {sorted.map((t) => (
              <tr key={t.id}>
                <td className="td"><StatusBadge status={t.from_status as never} /></td>
                <td className="td"><StatusBadge status={t.to_status as never} /></td>
                <td className="td">{roleToggles(t.allowed_roles, (r) => r.length && run(() => saveTransition({ ...t, allowed_roles: r })))}</td>
                <td className="td"><select className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-xs dark:border-navy-700" value={t.relation} onChange={(e) => run(() => saveTransition({ ...t, relation: e.target.value }))}>{Object.entries(REL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td className="td"><input type="checkbox" checked={t.requires_comment} onChange={(e) => run(() => saveTransition({ ...t, requires_comment: e.target.checked }))} /></td>
                <td className="td"><button onClick={() => confirm("Delete this transition rule?") && run(() => deleteTransition(t.id))}><Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Lookups
type LookupRow = { code: string; label: string; order: number; active: boolean; color?: string };
export function LookupAdmin({ title, table, rows, withColor }: { title: string; table: "severity_levels" | "priority_levels" | "bug_types" | "bug_categories"; rows: LookupRow[]; withColor?: boolean }) {
  const { pending, run, Msg } = useAct();
  const [d, setD] = useState<LookupRow>({ code: "", label: "", order: (rows.at(-1)?.order ?? 0) + 1, active: true, color: "#64748b" });
  return (
    <div className="rounded-md border border-slate-200 dark:border-navy-700">
      <div className="border-b border-slate-200 px-3 py-2 text-sm font-semibold dark:border-navy-700">{title}</div>
      <table className="min-w-full text-sm">
        <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
          {rows.map((r) => (
            <tr key={r.code}>
              <td className="td font-mono text-xs">{r.code}</td>
              <td className="td"><input className="w-full rounded border border-transparent bg-transparent px-1 hover:border-slate-300" defaultValue={r.label} onBlur={(e) => e.target.value !== r.label && run(() => saveLookup(table, { ...r, label: e.target.value }))} /></td>
              <td className="td w-16"><input type="number" className="w-14 rounded border border-transparent bg-transparent px-1 hover:border-slate-300" defaultValue={r.order} onBlur={(e) => Number(e.target.value) !== r.order && run(() => saveLookup(table, { ...r, order: Number(e.target.value) }))} /></td>
              {withColor && <td className="td w-10"><input type="color" defaultValue={r.color} onBlur={(e) => run(() => saveLookup(table, { ...r, color: e.target.value }))} /></td>}
              <td className="td w-20"><label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={r.active} onChange={(e) => run(() => saveLookup(table, { ...r, active: e.target.checked }))} /> Active</label></td>
            </tr>
          ))}
          <tr>
            <td className="td"><input className="input py-1 font-mono text-xs" placeholder="CODE" value={d.code} onChange={(e) => setD({ ...d, code: e.target.value })} /></td>
            <td className="td"><input className="input py-1 text-xs" placeholder="Label" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })} /></td>
            <td className="td"><input type="number" className="input w-16 py-1 text-xs" value={d.order} onChange={(e) => setD({ ...d, order: Number(e.target.value) })} /></td>
            {withColor && <td className="td"><input type="color" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })} /></td>}
            <td className="td"><button className="btn-primary btn-sm" disabled={pending || !d.code || !d.label} onClick={() => run(() => saveLookup(table, d), () => setD({ ...d, code: "", label: "", order: d.order + 1 }))}>Add</button></td>
          </tr>
        </tbody>
      </table>
      <div className="px-3 pb-2"><Msg /></div>
    </div>
  );
}

// ------------------------------------------------------------------ Settings
export function SettingsAdmin({ company, attachments, tickets, severities }: {
  company: { name: string; app_name?: string; tagline?: string };
  attachments: { max_mb: number; allowed_extensions: string[] };
  tickets: { default_due_days?: Record<string, number> };
  severities: { code: string; label: string }[];
}) {
  const { pending, run, Msg } = useAct();
  const [c, setC] = useState(company);
  const [mb, setMb] = useState(attachments.max_mb);
  const [ext, setExt] = useState(attachments.allowed_extensions.join(", "));
  const [due, setDue] = useState<Record<string, number>>(tickets.default_due_days ?? {});
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-2 rounded-md border border-slate-200 p-4 dark:border-navy-700">
        <h3 className="text-sm font-semibold">Company</h3>
        <div><label className="label">Company name</label><input className="input" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
        <div><label className="label">Tagline</label><input className="input" value={c.tagline ?? ""} onChange={(e) => setC({ ...c, tagline: e.target.value })} /></div>
        <button className="btn-primary btn-sm" disabled={pending} onClick={() => run(() => saveSetting("company", c))}>Save</button>
      </div>
      <div className="space-y-2 rounded-md border border-slate-200 p-4 dark:border-navy-700">
        <h3 className="text-sm font-semibold">Attachments</h3>
        <div><label className="label">Max file size (MB, free Supabase plan allows up to 50)</label><input className="input" type="number" min={1} max={50} value={mb} onChange={(e) => setMb(Number(e.target.value))} /></div>
        <div><label className="label">Allowed extensions</label><textarea className="input min-h-24 font-mono text-xs" value={ext} onChange={(e) => setExt(e.target.value)} /></div>
        <button className="btn-primary btn-sm" disabled={pending} onClick={() => run(() => saveSetting("attachments", { max_mb: mb, allowed_extensions: ext.split(/[\s,]+/).map((x) => x.replace(/^\./, "").toLowerCase()).filter(Boolean) }))}>Save</button>
      </div>
      <div className="space-y-2 rounded-md border border-slate-200 p-4 dark:border-navy-700">
        <h3 className="text-sm font-semibold">Default due dates (days after raising)</h3>
        {severities.map((s) => (
          <div key={s.code} className="flex items-center gap-2"><span className="w-24 text-sm">{s.label}</span>
            <input className="input w-24" type="number" min={0} value={due[s.code] ?? ""} onChange={(e) => setDue({ ...due, [s.code]: Number(e.target.value) })} /></div>
        ))}
        <button className="btn-primary btn-sm" disabled={pending} onClick={() => run(() => saveSetting("tickets", { default_due_days: due }))}>Save</button>
      </div>
      <div className="lg:col-span-3"><Msg /></div>
    </div>
  );
}

export function AuditTable({ rows }: { rows: { id: number; actor_email: string | null; action: string; entity: string; entity_id: string | null; details: unknown; created_at: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-navy-700">
      <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-navy-700">
        <thead className="bg-slate-50 dark:bg-navy-800/50"><tr><th className="th">When</th><th className="th">Who</th><th className="th">Action</th><th className="th">Entity</th><th className="th">ID</th><th className="th">Details</th></tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="td muted text-xs">{new Date(r.created_at).toLocaleString("en-GB")}</td>
              <td className="td text-xs">{r.actor_email ?? "system"}</td>
              <td className="td text-xs font-medium">{r.action}</td>
              <td className="td text-xs">{r.entity}</td>
              <td className="td max-w-[200px] truncate font-mono text-xs">{r.entity_id}</td>
              <td className="td text-xs">
                <button className="link" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Hide" : "View"}</button>
                {open === r.id && <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-[11px] dark:bg-navy-950">{JSON.stringify(r.details, null, 2)}</pre>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="muted p-4 text-sm">No audit entries.</p>}
      <p className="muted px-3 py-2 text-[11px]">Showing latest {rows.length} entries · {fmtDate(new Date().toISOString())}</p>
    </div>
  );
}
