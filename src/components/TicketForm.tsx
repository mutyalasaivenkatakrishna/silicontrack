"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTicket, updateTicket } from "@/app/(app)/issues/actions";
import { FilePicker } from "@/components/FilePicker";
import { uploadAttachments, type AttachmentPolicy, type PendingFile } from "@/lib/attachments";
import { REGRESSION_STATUS, ROLE_SHORT, type AppRole } from "@/lib/constants";
import type { Lookups } from "@/lib/lookups";

type Ticket = Record<string, string | null>;

function Section({ title, children, hint }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="card-h"><span>{title}</span>{hint && <span className="muted text-xs font-normal">{hint}</span>}</div>
      <div className="grid gap-4 p-4 md:grid-cols-2">{children}</div>
    </section>
  );
}
function Field({ label, children, full, required }: { label: string; children: React.ReactNode; full?: boolean; required?: boolean }) {
  return <div className={full ? "md:col-span-2" : ""}><label className="label">{label}{required && <span className="text-rose-500"> *</span>}</label>{children}</div>;
}

export function TicketForm({ lookups, me, policy, dueDays, ticket, reporterName }: {
  lookups: Lookups; me: { id: string; full_name: string }; policy: AttachmentPolicy; dueDays: Record<string, number>;
  ticket?: Ticket & { id: string; key: string }; reporterName?: string;
}) {
  const router = useRouter();
  const edit = !!ticket;
  const v = (k: string) => (ticket?.[k] ?? "") as string;
  const [project, setProject] = useState(v("project_id"));
  const [ip, setIp] = useState(v("ip_id"));
  const [severity, setSeverity] = useState(v("severity"));
  const [due, setDue] = useState(v("due_date"));
  const [dueTouched, setDueTouched] = useState(edit);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [phase, setPhase] = useState("");

  const ips = useMemo(() => lookups.ips.filter((x) => x.project_id === project), [lookups.ips, project]);
  const modules = useMemo(() => lookups.modules.filter((x) => x.ip_id === ip), [lookups.modules, ip]);
  const projects = lookups.projects.filter((p) => p.status === "active" || p.id === project);
  const people = lookups.people.filter((p) => p.active);

  const onSeverity = (s: string) => {
    setSeverity(s);
    if (!dueTouched && dueDays[s]) setDue(new Date(Date.now() + dueDays[s] * 864e5).toISOString().slice(0, 10));
  };

  const submit = (fd: FormData) => {
    setError(null);
    start(async () => {
      if (edit) {
        const r = await updateTicket(ticket.id, fd);
        if (!r.ok) return setError(r.error);
        router.push(`/issues/${ticket.key}`);
        router.refresh();
        return;
      }
      setPhase("Creating ticket…");
      const r = await createTicket(fd);
      if (!r.ok) { setPhase(""); return setError(r.error); }
      if (files.length) {
        setPhase(`Uploading ${files.length} attachment(s)…`);
        const errs = await uploadAttachments(r.data!.id, files, me.id);
        if (errs.length) alert(`Ticket ${r.data!.key} created, but some uploads failed:\n${errs.join("\n")}`);
      }
      router.push(`/issues/${r.data!.key}?created=1`);
    });
  };

  return (
    <form action={submit} className="space-y-4">
      <Section title="Basic information" hint={edit ? ticket.key : "Bug ID is generated automatically (BUG-xxxx)"}>
        <Field label="Bug title" full required>
          <input className="input" name="title" required minLength={5} maxLength={200} defaultValue={v("title")}
            placeholder="e.g. False EOP flag asserted for valid USB packet" />
        </Field>
        <Field label="Project" required>
          <select className="input" name="project_id" required value={project} onChange={(e) => { setProject(e.target.value); setIp(""); }}>
            <option value="">Select project…</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.code} – {p.name}</option>)}
          </select>
        </Field>
        <Field label="IP">
          <select className="input" name="ip_id" value={ip} onChange={(e) => setIp(e.target.value)} disabled={!project}>
            <option value="">{project ? (ips.length ? "Select IP…" : "No IPs configured") : "Select a project first"}</option>
            {ips.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <Field label="Module">
          <select className="input" name="module_id" defaultValue={v("module_id")} key={ip} disabled={!ip}>
            <option value="">{ip ? (modules.length ? "Select module…" : "No modules configured") : "Select an IP first"}</option>
            {modules.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <Field label="Submodule / block"><input className="input" name="submodule" defaultValue={v("submodule")} placeholder="e.g. crc16_gen" /></Field>
        <Field label="Design version / RTL revision"><input className="input" name="rtl_revision" defaultValue={v("rtl_revision")} placeholder="e.g. rtl_r1.4.2 or git sha" /></Field>
        <Field label="Reported by"><input className="input" disabled value={reporterName ?? me.full_name} /></Field>
        {!edit ? (
          <Field label="Assign to">
            <select className="input" name="assignee_id" defaultValue="">
              <option value="">Leave unassigned (lead will assign)</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.full_name} · {ROLE_SHORT[p.role as AppRole]}{p.team ? ` · ${p.team}` : ""}</option>)}
            </select>
          </Field>
        ) : <Field label="Fixed in RTL revision"><input className="input" name="fixed_in_revision" defaultValue={v("fixed_in_revision")} /></Field>}
        <Field label="Bug category">
          <select className="input" name="category" defaultValue={v("category")}>
            <option value="">—</option>
            {lookups.categories.filter((c) => c.active || c.code === v("category")).map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Due date">
          <input className="input" type="date" name="due_date" value={due} onChange={(e) => { setDue(e.target.value); setDueTouched(true); }} />
        </Field>
      </Section>

      <Section title="Bug classification">
        <Field label="Severity" required>
          <select className="input" name="severity" required value={severity} onChange={(e) => onSeverity(e.target.value)}>
            <option value="">Select…</option>
            {lookups.severities.filter((s) => s.active || s.code === severity).map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Priority" required>
          <select className="input" name="priority" required defaultValue={v("priority")}>
            <option value="">Select…</option>
            {lookups.priorities.filter((s) => s.active || s.code === v("priority")).map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Bug type" required>
          <select className="input" name="bug_type" required defaultValue={v("bug_type")}>
            <option value="">Select…</option>
            {lookups.bugTypes.filter((s) => s.active || s.code === v("bug_type")).map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Regression status">
          <select className="input" name="regression_status" defaultValue={v("regression_status")}>
            <option value="">—</option>
            {Object.entries(REGRESSION_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Technical details">
        <Field label="Bug description" full required>
          <textarea className="input min-h-28 font-mono text-[13px]" name="description" required minLength={10} defaultValue={v("description")}
            placeholder="What fails, where, and under which configuration." />
        </Field>
        <Field label="Steps to reproduce" full>
          <textarea className="input min-h-24 font-mono text-[13px]" name="steps_to_reproduce" defaultValue={v("steps_to_reproduce")}
            placeholder={"1. make sim TEST=usb_pkt_test SEED=12345\n2. ..."} />
        </Field>
        <Field label="Test case name"><input className="input font-mono" name="test_case" defaultValue={v("test_case")} placeholder="usb_pkt_long_payload_test" /></Field>
        <Field label="Seed"><input className="input font-mono" name="test_seed" defaultValue={v("test_seed")} /></Field>
        <Field label="Simulation environment"><input className="input" name="sim_environment" defaultValue={v("sim_environment")} placeholder="UVM 1.2 / block-level TB / SoC top" /></Field>
        <Field label="Simulator / EDA tool & version"><input className="input" name="eda_tool" defaultValue={v("eda_tool")} placeholder="VCS W-2024.09, Xcelium 24.03, Questa 2024.2, JasperGold…" /></Field>
        <Field label="Assertion ID (SVA / formal property)"><input className="input font-mono" name="assertion_id" defaultValue={v("assertion_id")} /></Field>
        <div className="hidden md:block" />
        <Field label="Expected result"><textarea className="input min-h-20" name="expected_result" defaultValue={v("expected_result")} /></Field>
        <Field label="Actual result"><textarea className="input min-h-20" name="actual_result" defaultValue={v("actual_result")} /></Field>
        <Field label="Root cause (optional)"><textarea className="input min-h-20" name="root_cause" defaultValue={v("root_cause")} /></Field>
        <Field label="Suggested fix (optional)"><textarea className="input min-h-20" name="suggested_fix" defaultValue={v("suggested_fix")} /></Field>
        <Field label="Additional notes" full><textarea className="input min-h-16" name="notes" defaultValue={v("notes")} /></Field>
        {edit && <Field label="Resolution details" full><textarea className="input min-h-16" name="resolution" defaultValue={v("resolution")} /></Field>}
      </Section>

      {!edit && (
        <section className="card">
          <div className="card-h">Evidence attachments</div>
          <div className="p-4"><FilePicker files={files} setFiles={setFiles} policy={policy} onError={setError} /></div>
        </section>
      )}

      {error && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur dark:border-navy-700 dark:bg-navy-950/95">
        {phase && <span className="muted mr-auto text-sm">{phase}</span>}
        <button type="button" className="btn-secondary" onClick={() => router.back()}>Cancel</button>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : edit ? "Save changes" : "Submit bug"}</button>
      </div>
    </form>
  );
}
