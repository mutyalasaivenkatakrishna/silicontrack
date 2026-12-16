"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { flushNotificationEmails } from "@/lib/email";
import { STATUSES } from "@/lib/constants";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const optUuid = z.string().uuid().optional().or(z.literal("")).transform((v) => (v ? v : null));

const TicketSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(200),
  project_id: z.string().uuid("Select a project"),
  ip_id: optUuid,
  module_id: optUuid,
  submodule: opt(120),
  rtl_revision: opt(120),
  assignee_id: optUuid,
  category: opt(40),
  severity: z.string().min(1, "Select severity").max(40),
  priority: z.string().min(1, "Select priority").max(40),
  bug_type: z.string().min(1, "Select bug type").max(40),
  description: z.string().trim().min(10, "Describe the bug (at least 10 characters)").max(20000),
  steps_to_reproduce: opt(20000),
  test_case: opt(300),
  test_seed: opt(100),
  sim_environment: opt(2000),
  eda_tool: opt(300),
  assertion_id: opt(300),
  regression_status: z.enum(["not_run", "running", "passing", "failing", "partial"]).optional().or(z.literal("")).transform((v) => (v ? v : null)),
  expected_result: opt(20000),
  actual_result: opt(20000),
  root_cause: opt(20000),
  suggested_fix: opt(20000),
  notes: opt(20000),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => (v ? v : null)),
});

function formToObject(fd: FormData) {
  const o: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === "string") o[k] = v; });
  return o;
}

function friendly(msg: string) {
  if (/permission denied|row-level security/i.test(msg)) return "You don't have permission to do that.";
  return msg;
}

function emailsLater() {
  after(() => flushNotificationEmails().catch(() => undefined));
}

export async function createTicket(fd: FormData): Promise<ActionResult<{ id: string; key: string }>> {
  const me = await getProfile();
  const parsed = TicketSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets")
    .insert({ ...parsed.data, reporter_id: me.id })
    .select("id,key")
    .single();
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/dashboard");
  emailsLater();
  return { ok: true, data };
}

const EditSchema = TicketSchema.omit({ assignee_id: true }).extend({
  fixed_in_revision: opt(120),
  resolution: opt(20000),
});

export async function updateTicket(id: string, fd: FormData): Promise<ActionResult> {
  await getProfile();
  const parsed = EditSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tickets").update(parsed.data).eq("id", id).select("key");
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data?.length) return { ok: false, error: "Only the reporter, assignee, a lead or an admin can edit this ticket." };
  revalidatePath(`/issues/${data[0]!.key}`);
  return { ok: true };
}

export async function changeStatus(input: {
  id: string; to: string; comment?: string; fixed_in_revision?: string; resolution?: string; duplicate_of?: string;
}): Promise<ActionResult> {
  await getProfile();
  if (!(STATUSES as string[]).includes(input.to)) return { ok: false, error: "Unknown status" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("change_ticket_status", {
    p_ticket_id: input.id, p_to: input.to, p_comment: input.comment || null,
    p_fixed_in_revision: input.fixed_in_revision || null, p_resolution: input.resolution || null,
    p_duplicate_of: input.duplicate_of || null,
  });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/issues/${(data as { key: string }).key}`);
  revalidatePath("/dashboard");
  emailsLater();
  return { ok: true };
}

export async function assignTicket(input: { id: string; assignee: string | null; note?: string }): Promise<ActionResult> {
  await getProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assign_ticket", {
    p_ticket_id: input.id, p_assignee: input.assignee || null, p_note: input.note || null,
  });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/issues/${(data as { key: string }).key}`);
  emailsLater();
  return { ok: true };
}

const CommentSchema = z.object({
  ticket_id: z.string().uuid(),
  parent_id: z.string().uuid().optional().nullable(),
  body: z.string().trim().min(1, "Comment cannot be empty").max(20000),
  kind: z.enum(["comment", "debug_update", "rtl_change", "verification", "question"]).default("comment"),
});

export async function addComment(input: z.input<typeof CommentSchema>): Promise<ActionResult<{ id: string }>> {
  const me = await getProfile();
  const parsed = CommentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ticket_comments")
    .insert({ ...parsed.data, author_id: me.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendly(error.message) };
  emailsLater();
  return { ok: true, data };
}

export async function toggleImportant(commentId: string, value: boolean, key: string): Promise<ActionResult> {
  await getProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.from("ticket_comments").update({ is_important: value }).eq("id", commentId).select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data?.length) return { ok: false, error: "Only the author, reporter, assignee or a lead can mark this." };
  revalidatePath(`/issues/${key}`);
  return { ok: true };
}

export async function refreshTicket(key: string) {
  revalidatePath(`/issues/${key}`);
  emailsLater();
}
