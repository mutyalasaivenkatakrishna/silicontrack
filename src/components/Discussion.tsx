"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CornerDownRight, Paperclip, Star } from "lucide-react";
import { addComment, refreshTicket, toggleImportant } from "@/app/(app)/issues/actions";
import { FilePicker } from "@/components/FilePicker";
import { RichText } from "@/components/RichText";
import { Avatar, RoleBadge } from "@/components/ui";
import { uploadAttachments, type AttachmentPolicy, type PendingFile } from "@/lib/attachments";
import { COMMENT_KINDS, type AppRole } from "@/lib/constants";
import { fmtDateTime, formatBytes, cn } from "@/lib/utils";

export type CommentRow = {
  id: string; parent_id: string | null; body: string; kind: keyof typeof COMMENT_KINDS; is_important: boolean; created_at: string;
  author: { id: string; full_name: string; role: AppRole; handle: string } | null;
};
export type AttachmentRow = { id: string; comment_id: string | null; file_name: string; size_bytes: number; kind: string; created_at: string };

function Composer({ ticketId, ticketKey, parentId, meId, people, policy, onDone, autoFocus }: {
  ticketId: string; ticketKey: string; parentId?: string; meId: string; policy: AttachmentPolicy; autoFocus?: boolean;
  people: { handle: string; full_name: string }[]; onDone?: () => void;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<keyof typeof COMMENT_KINDS>("comment");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [showFiles, setShowFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);

  const mention = useMemo(() => {
    const m = body.slice(0, caret).match(/@([a-z0-9._-]*)$/i);
    if (!m) return null;
    const q = m[1]!.toLowerCase();
    return people.filter((p) => p.handle.startsWith(q) || p.full_name.toLowerCase().includes(q)).slice(0, 6);
  }, [body, caret, people]);

  const insertMention = (handle: string) => {
    const pos = ref.current?.selectionStart ?? body.length;
    const before = body.slice(0, pos).replace(/@([a-z0-9._-]*)$/i, `@${handle} `);
    setBody(before + body.slice(pos));
    setCaret(before.length);
    ref.current?.focus();
  };

  const submit = () => start(async () => {
    setError(null);
    const r = await addComment({ ticket_id: ticketId, parent_id: parentId ?? null, body, kind });
    if (!r.ok) return setError(r.error);
    if (files.length) {
      const errs = await uploadAttachments(ticketId, files, meId, r.data!.id);
      if (errs.length) setError(errs.join("; "));
    }
    setBody(""); setFiles([]); setShowFiles(false);
    await refreshTicket(ticketKey);
    router.refresh();
    onDone?.();
  });

  return (
    <div className="space-y-2">
      <div className="relative">
        <textarea ref={ref} autoFocus={autoFocus} className="input min-h-24" value={body} onChange={(e) => { setBody(e.target.value); setCaret(e.target.selectionStart); }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          placeholder={parentId ? "Write a reply…" : "Share debug observations, RTL changes, simulation results… Use @name to mention an engineer."}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && body.trim()) submit(); }} />
        {mention && mention.length > 0 && (
          <ul className="card absolute left-2 top-full z-10 mt-1 w-64 py-1 text-sm shadow-lg">
            {mention.map((p) => (
              <li key={p.handle}><button type="button" className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-slate-100 dark:hover:bg-navy-800"
                onMouseDown={(e) => { e.preventDefault(); insertMention(p.handle); }}>
                <Avatar name={p.full_name} /> <span>{p.full_name}</span> <span className="muted text-xs">@{p.handle}</span></button></li>
            ))}
          </ul>
        )}
      </div>
      {showFiles && <FilePicker compact files={files} setFiles={setFiles} policy={policy} onError={setError} />}
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto py-1.5 text-xs" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof COMMENT_KINDS)}>
          {Object.entries(COMMENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setShowFiles((s) => !s)}><Paperclip className="h-3.5 w-3.5" /> Attach{files.length ? ` (${files.length})` : ""}</button>
        <span className="muted ml-auto hidden text-[11px] sm:inline">Ctrl+Enter to post</span>
        {onDone && <button type="button" className="btn-secondary btn-sm" onClick={onDone}>Cancel</button>}
        <button type="button" className="btn-primary btn-sm" disabled={pending || !body.trim()} onClick={submit}>{pending ? "Posting…" : parentId ? "Reply" : "Post comment"}</button>
      </div>
    </div>
  );
}

const KIND_STYLE: Record<string, string> = {
  debug_update: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300",
  rtl_change: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300",
  verification: "bg-teal-50 text-teal-700 ring-teal-600/20 dark:bg-teal-500/10 dark:text-teal-300",
  question: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300",
};

export function Discussion({ ticket, comments, attachments, meId, people, policy }: {
  ticket: { id: string; key: string }; comments: CommentRow[]; attachments: AttachmentRow[]; meId: string;
  people: { handle: string; full_name: string }[]; policy: AttachmentPolicy;
}) {
  const router = useRouter();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [onlyImportant, setOnlyImportant] = useState(false);
  const roots = comments.filter((c) => !c.parent_id && (!onlyImportant || c.is_important));
  const replies = (id: string) => comments.filter((c) => c.parent_id === id);
  const files = (id: string) => attachments.filter((a) => a.comment_id === id);

  const renderItem = (c: CommentRow, nested?: boolean) => (
    <div key={c.id} className={cn("flex gap-3", nested && "mt-3")}>
      <Avatar name={c.author?.full_name} size="h-7 w-7 text-[10px]" />
      <div className={cn("min-w-0 flex-1 rounded-md border px-3 py-2",
        c.is_important ? "border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/5" : "border-slate-200 dark:border-navy-700")}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold">{c.author?.full_name}</span>
          {c.author && <RoleBadge role={c.author.role} />}
          {c.kind !== "comment" && <span className={cn("badge", KIND_STYLE[c.kind])}>{COMMENT_KINDS[c.kind]}</span>}
          <span className="muted">{fmtDateTime(c.created_at)}</span>
          <button title={c.is_important ? "Unmark important" : "Mark important"} className="ml-auto"
            onClick={async () => { const r = await toggleImportant(c.id, !c.is_important, ticket.key); if (!r.ok) alert(r.error); else router.refresh(); }}>
            <Star className={cn("h-3.5 w-3.5", c.is_important ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
          </button>
        </div>
        <RichText text={c.body} className="mt-1" />
        {files(c.id).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {files(c.id).map((a) => (
              <a key={a.id} href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-xs hover:bg-slate-50 dark:border-navy-700 dark:hover:bg-navy-800">
                <Paperclip className="h-3 w-3" /> {a.file_name} <span className="muted">({formatBytes(a.size_bytes)})</span></a>
            ))}
          </div>
        )}
        {!nested && (
          <button className="muted mt-1 inline-flex items-center gap-1 text-xs hover:text-brand-600" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>
            <CornerDownRight className="h-3 w-3" /> Reply</button>
        )}
        {!nested && replies(c.id).map((r) => renderItem(r, true))}
        {replyTo === c.id && (
          <div className="mt-3"><Composer autoFocus ticketId={ticket.id} ticketKey={ticket.key} parentId={c.id} meId={meId} people={people} policy={policy} onDone={() => setReplyTo(null)} /></div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="muted text-xs">{comments.length} comment{comments.length === 1 ? "" : "s"} · discussion history is permanent</span>
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={onlyImportant} onChange={(e) => setOnlyImportant(e.target.checked)} /> Important only</label>
      </div>
      {roots.map((c) => renderItem(c))}
      {roots.length === 0 && <p className="muted text-sm">No comments yet. Start the discussion below.</p>}
      <div className="border-t border-slate-200 pt-4 dark:border-navy-700">
        <Composer ticketId={ticket.id} ticketKey={ticket.key} meId={meId} people={people} policy={policy} />
      </div>
    </div>
  );
}
