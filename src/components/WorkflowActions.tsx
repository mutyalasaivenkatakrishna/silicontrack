"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Pencil, UserPlus } from "lucide-react";
import { assignTicket, changeStatus } from "@/app/(app)/issues/actions";
import { STATUS_LABELS, ROLE_SHORT, type AppRole, type TicketStatus } from "@/lib/constants";

type Transition = { to: TicketStatus; requiresComment: boolean };
const PRIMARY: TicketStatus[] = ["IN_PROGRESS", "FIXED", "VERIFIED", "CLOSED"];
const VERB: Partial<Record<TicketStatus, string>> = {
  OPEN: "Open", IN_PROGRESS: "Start work", FIXED: "Mark Fixed – Ready for Verification", VERIFIED: "Mark Verified",
  CLOSED: "Close", REOPENED: "Reopen", REJECTED: "Reject", DUPLICATE: "Mark Duplicate", ON_HOLD: "Put on hold",
  NEEDS_INFO: "Request more info", ASSIGNED: "Back to Assigned",
};

export function WorkflowActions({ ticket, transitions, canAssign, canEdit, people, isAdmin }: {
  ticket: { id: string; key: string; status: TicketStatus; assignee_id: string | null };
  transitions: Transition[]; canAssign: boolean; canEdit: boolean; isAdmin: boolean;
  people: { id: string; full_name: string; role: string }[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Transition | "assign" | null>(null);
  const [comment, setComment] = useState("");
  const [rev, setRev] = useState("");
  const [dup, setDup] = useState("");
  const [assignee, setAssignee] = useState(ticket.assignee_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const close = () => { setDialog(null); setComment(""); setError(null); };
  const run = () => start(async () => {
    setError(null);
    const r = dialog === "assign"
      ? await assignTicket({ id: ticket.id, assignee: assignee || null, note: comment })
      : await changeStatus({ id: ticket.id, to: (dialog as Transition).to, comment, fixed_in_revision: rev, duplicate_of: dup, resolution: undefined });
    if (!r.ok) return setError(r.error);
    close();
    router.refresh();
  });

  const primary = transitions.filter((t) => PRIMARY.includes(t.to) || t.to === "REOPENED");
  const secondary = transitions.filter((t) => !primary.includes(t));
  const t = dialog && dialog !== "assign" ? dialog : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {primary.map((tr) => (
        <button key={tr.to} onClick={() => setDialog(tr)}
          className={tr.to === "REOPENED" ? "btn-danger" : "btn-primary"}>{VERB[tr.to] ?? STATUS_LABELS[tr.to]}</button>
      ))}
      {canAssign && <button className="btn-secondary" onClick={() => setDialog("assign")}><UserPlus className="h-4 w-4" /> {ticket.assignee_id ? "Reassign" : "Assign"}</button>}
      {secondary.length > 0 && (
        <select className="input w-auto py-1.5" value="" onChange={(e) => { const x = secondary.find((s) => s.to === e.target.value); if (x) setDialog(x); }}>
          <option value="">{isAdmin ? "More / admin override…" : "More actions…"}</option>
          {secondary.map((s) => <option key={s.to} value={s.to}>{VERB[s.to] ?? STATUS_LABELS[s.to]}</option>)}
        </select>
      )}
      {canEdit && <Link href={`/issues/${ticket.key}/edit`} className="btn-secondary"><Pencil className="h-4 w-4" /> Edit</Link>}

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={close}>
          <div className="card w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold">
              {dialog === "assign" ? `Assign ${ticket.key}` : `${ticket.key}: ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[t!.to]}`}
            </h3>
            <div className="mt-4 space-y-3">
              {dialog === "assign" && (
                <div><label className="label">Assignee</label>
                  <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    <option value="">Unassigned</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.full_name} · {ROLE_SHORT[p.role as AppRole]}</option>)}
                  </select></div>
              )}
              {t?.to === "FIXED" && (
                <div><label className="label">Fixed in RTL revision</label>
                  <input className="input font-mono" value={rev} onChange={(e) => setRev(e.target.value)} placeholder="e.g. rtl_r1.4.3 / commit sha" /></div>
              )}
              {t?.to === "DUPLICATE" && (
                <div><label className="label">Duplicate of (Bug ID)</label>
                  <input className="input font-mono" value={dup} onChange={(e) => setDup(e.target.value)} placeholder="BUG-0012" /></div>
              )}
              <div>
                <label className="label">
                  {dialog === "assign" ? "Note (optional)" : t?.requiresComment ? "Comment (required)" : "Comment (optional)"}
                </label>
                <textarea className="input min-h-24" value={comment} onChange={(e) => setComment(e.target.value)}
                  placeholder={t?.to === "FIXED" ? "Describe the RTL fix and what was changed." : t?.to === "REOPENED" ? "Why does the issue persist? Attach new evidence in the discussion." : t?.to === "VERIFIED" ? "Tests / seeds / regression run used to verify." : ""} />
              </div>
              {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-secondary" onClick={close}>Cancel</button>
              <button className="btn-primary" disabled={pending || (!!t?.requiresComment && !comment.trim())} onClick={run}>{pending ? "Saving…" : "Confirm"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
