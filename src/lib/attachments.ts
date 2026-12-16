"use client";

import { createClient } from "@/lib/supabase/client";
import type { AttachmentKind } from "@/lib/constants";

export type PendingFile = { file: File; kind: AttachmentKind };
export type AttachmentPolicy = { max_mb: number; allowed_extensions: string[] };

export function validateFile(f: File, policy: AttachmentPolicy): string | null {
  const ext = f.name.includes(".") ? f.name.split(".").pop()!.toLowerCase() : "";
  if (!policy.allowed_extensions.includes(ext)) return `${f.name}: file type .${ext || "?"} is not allowed`;
  if (f.size > policy.max_mb * 1024 * 1024) return `${f.name}: larger than ${policy.max_mb} MB`;
  if (f.size === 0) return `${f.name}: file is empty`;
  return null;
}

export function guessKind(name: string): AttachmentKind {
  const n = name.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg|vcd|fsdb|fst|wlf|shm)$/.test(n)) return "waveform";
  if (/cov|\.ucdb$|\.vdb$/.test(n)) return "coverage_report";
  if (/assert|sva/.test(n)) return "assertion_report";
  if (/err/.test(n)) return "error_log";
  if (/\.log$/.test(n)) return "sim_log";
  if (/(tb|test|seq|env).*\.(sv|svh)$/.test(n)) return "tb_snippet";
  if (/\.(v|sv|vh|svh|vhd|vhdl)$/.test(n)) return "rtl_snippet";
  return "other";
}

export async function uploadAttachments(ticketId: string, files: PendingFile[], userId: string, commentId?: string) {
  const supabase = createClient();
  const errors: string[] = [];
  for (const { file, kind } of files) {
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
    const path = `${ticketId}/${crypto.randomUUID()}-${safe}`;
    const up = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type || "application/octet-stream" });
    if (up.error) { errors.push(`${file.name}: ${up.error.message}`); continue; }
    const ins = await supabase.from("ticket_attachments").insert({
      ticket_id: ticketId, comment_id: commentId ?? null, uploaded_by: userId, kind,
      file_name: file.name.slice(0, 255), storage_path: path, size_bytes: file.size, mime_type: file.type || null,
    });
    if (ins.error) errors.push(`${file.name}: ${ins.error.message}`);
  }
  return errors;
}
