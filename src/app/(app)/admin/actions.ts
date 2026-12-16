"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { ROLES, STATUSES } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";

type R = { ok: true; message?: string } | { ok: false; error: string };
const done = (message?: string): R => { revalidatePath("/", "layout"); return { ok: true, message }; };

const Role = z.enum(ROLES as [string, ...string[]]);

export async function upsertAllowed(input: { email: string; role: string; full_name?: string; team?: string; active?: boolean }): Promise<R> {
  await requireRole(["admin"]);
  const p = z.object({ email: z.string().trim().toLowerCase().email(), role: Role, full_name: z.string().trim().max(120).optional(), team: z.string().trim().max(80).optional(), active: z.boolean().default(true) }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]!.message };
  const s = await createClient();
  const { error } = await s.from("allowed_emails").upsert({ ...p.data, full_name: p.data.full_name || null, team: p.data.team || null });
  return error ? { ok: false, error: error.message } : done();
}

/** Bulk add: one per line → "email, role, Full Name, Team" (role/name/team optional). */
export async function bulkAllow(text: string, defaultRole: string): Promise<R> {
  await requireRole(["admin"]);
  const rows: { email: string; role: string; full_name: string | null; team: string | null }[] = [];
  const bad: string[] = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const [email, role, name, team] = line.split(/[,;\t]/).map((x) => x?.trim());
    const r = (role && (ROLES as string[]).includes(role) ? role : defaultRole);
    if (!z.string().email().safeParse(email?.toLowerCase()).success) { bad.push(line); continue; }
    rows.push({ email: email!.toLowerCase(), role: r, full_name: name || null, team: team || null });
  }
  if (!rows.length) return { ok: false, error: "No valid emails found." };
  const s = await createClient();
  const { error } = await s.from("allowed_emails").upsert(rows, { onConflict: "email" });
  if (error) return { ok: false, error: error.message };
  return done(`${rows.length} email(s) added/updated.${bad.length ? ` Skipped invalid: ${bad.join(" | ")}` : ""}`);
}

export async function removeAllowed(email: string): Promise<R> {
  await requireRole(["admin"]);
  const s = await createClient();
  const { error } = await s.from("allowed_emails").delete().eq("email", email);
  return error ? { ok: false, error: error.message } : done();
}

export async function saveTransition(input: { id?: number; from_status: string; to_status: string; allowed_roles: string[]; relation: string; requires_comment: boolean }): Promise<R> {
  await requireRole(["admin"]);
  const p = z.object({
    id: z.number().optional(), from_status: z.enum(STATUSES as [string, ...string[]]), to_status: z.enum(STATUSES as [string, ...string[]]),
    allowed_roles: z.array(Role).min(1, "Pick at least one role"), relation: z.enum(["any", "assignee", "reporter", "party"]), requires_comment: z.boolean(),
  }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]!.message };
  if (p.data.from_status === p.data.to_status) return { ok: false, error: "From and To must differ" };
  const s = await createClient();
  const { id, ...row } = p.data;
  const { error } = id ? await s.from("workflow_transitions").update(row).eq("id", id) : await s.from("workflow_transitions").upsert(row, { onConflict: "from_status,to_status" });
  return error ? { ok: false, error: error.message } : done();
}

export async function deleteTransition(id: number): Promise<R> {
  await requireRole(["admin"]);
  const s = await createClient();
  const { error } = await s.from("workflow_transitions").delete().eq("id", id);
  return error ? { ok: false, error: error.message } : done();
}

const LOOKUP_TABLES = { severity_levels: "rank", priority_levels: "rank", bug_types: "sort_order", bug_categories: "sort_order" } as const;
export async function saveLookup(table: keyof typeof LOOKUP_TABLES, row: { code: string; label: string; order: number; active: boolean; color?: string }): Promise<R> {
  await requireRole(["admin"]);
  if (!(table in LOOKUP_TABLES)) return { ok: false, error: "Unknown table" };
  const code = row.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
  if (!code || !row.label.trim()) return { ok: false, error: "Code and label are required" };
  const s = await createClient();
  const rec: Record<string, unknown> = { code, label: row.label.trim().slice(0, 60), active: row.active, [LOOKUP_TABLES[table]]: Number(row.order) || 100 };
  if (table === "severity_levels" || table === "priority_levels") rec.color = /^#[0-9a-f]{6}$/i.test(row.color ?? "") ? row.color : "#64748b";
  const { error } = await s.from(table).upsert(rec);
  return error ? { ok: false, error: error.message } : done();
}

export async function saveSetting(key: "company" | "attachments" | "tickets", value: unknown): Promise<R> {
  const me = await requireRole(["admin"]);
  const schemas = {
    company: z.object({ name: z.string().min(1).max(80), app_name: z.string().max(40).optional(), tagline: z.string().max(120).optional() }),
    attachments: z.object({ max_mb: z.number().min(1).max(50), allowed_extensions: z.array(z.string().regex(/^[a-z0-9]{1,8}$/)).min(1) }),
    tickets: z.object({ default_due_days: z.record(z.string(), z.number().int().min(0).max(365)) }),
  };
  const p = schemas[key].safeParse(value);
  if (!p.success) return { ok: false, error: p.error.issues[0]!.message };
  const s = await createClient();
  const { error } = await s.from("app_settings").upsert({ key, value: p.data, updated_by: me.id, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  if (key === "attachments") {
    // keep the storage bucket's hard limit in sync (needs the service-role key on the server)
    const admin = createAdminClient();
    const mb = (p.data as { max_mb: number }).max_mb;
    if (admin) await admin.storage.updateBucket("attachments", { public: false, fileSizeLimit: mb * 1024 * 1024 });
    else return done("Saved. Note: set SUPABASE_SERVICE_ROLE_KEY so the storage size limit is updated too.");
  }
  return done("Saved.");
}
