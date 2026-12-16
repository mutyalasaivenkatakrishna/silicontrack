"use client";

import { useRef } from "react";
import { Paperclip, X } from "lucide-react";
import { ATTACHMENT_KINDS, type AttachmentKind } from "@/lib/constants";
import { guessKind, validateFile, type AttachmentPolicy, type PendingFile } from "@/lib/attachments";
import { formatBytes } from "@/lib/utils";

export function FilePicker({ files, setFiles, policy, onError, compact }: {
  files: PendingFile[]; setFiles: (f: PendingFile[]) => void; policy: AttachmentPolicy; onError: (e: string | null) => void; compact?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      const err = validateFile(f, policy);
      if (err) { onError(err); continue; }
      next.push({ file: f, kind: guessKind(f.name) });
    }
    setFiles(next.slice(0, 20));
  };
  return (
    <div>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
        onClick={() => ref.current?.click()}
        className={`cursor-pointer rounded-md border border-dashed border-slate-300 text-center text-sm hover:border-brand-500 dark:border-navy-700 ${compact ? "px-3 py-2" : "px-4 py-6"}`}>
        <Paperclip className="mx-auto mb-1 h-4 w-4 text-slate-400" />
        <span className="muted">{compact ? "Attach files" : "Drop waveforms, logs, RTL/TB snippets, reports – or click to browse"}</span>
        <span className="muted block text-[11px]">Max {policy.max_mb} MB per file</span>
        <input ref={ref} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-2 rounded border border-slate-200 px-2 py-1 text-xs dark:border-navy-700">
              <span className="min-w-0 flex-1 truncate font-mono">{f.file.name}</span>
              <span className="muted">{formatBytes(f.file.size)}</span>
              <select className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-xs dark:border-navy-700" value={f.kind}
                onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, kind: e.target.value as AttachmentKind } : x)))}>
                {Object.entries(ATTACHMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
