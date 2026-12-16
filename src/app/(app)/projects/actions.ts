"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

type R = { ok: true } | { ok: false; error: string };
const fail = (m: string): R => ({ ok: false, error: /permission|row-level/i.test(m) ? "Only Admins and Leads can manage projects." : /duplicate key/i.test(m) ? "That name/code already exists." : m });

const ProjectSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,16}$/, "Code: 2–16 chars, A–Z, 0–9, _ or -"),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  lead_id: z.string().uuid().optional().or(z.literal("")).transform((v) => v || null),
  status: z.enum(["active", "on_hold", "archived"]).default("active"),
});

export async function saveProject(id: string | null, fd: FormData): Promise<R> {
  const me = await getProfile();
  const parsed = ProjectSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const s = await createClient();
  const res = id
    ? await s.from("projects").update(parsed.data).eq("id", id).select("id")
    : await s.from("projects").insert({ ...parsed.data, created_by: me.id }).select("id");
  if (res.error) return fail(res.error.message);
  if (!res.data?.length) return fail("permission");
  if (!id && parsed.data.lead_id) await s.from("project_members").insert({ project_id: res.data[0]!.id, user_id: parsed.data.lead_id, added_by: me.id });
  revalidatePath("/projects", "layout");
  return { ok: true };
}

export async function addIp(projectId: string, name: string, ownerId: string | null, description?: string): Promise<R> {
  await getProfile();
  if (!name.trim()) return { ok: false, error: "Name required" };
  const s = await createClient();
  const { error } = await s.from("ips").insert({ project_id: projectId, name: name.trim(), owner_id: ownerId || null, description: description || null });
  if (error) return fail(error.message);
  revalidatePath("/projects", "layout");
  return { ok: true };
}

export async function updateIp(id: string, patch: { name?: string; owner_id?: string | null }): Promise<R> {
  await getProfile();
  const s = await createClient();
  const { data, error } = await s.from("ips").update(patch).eq("id", id).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("permission");
  revalidatePath("/projects", "layout");
  return { ok: true };
}

export async function addModule(ipId: string, name: string): Promise<R> {
  await getProfile();
  if (!name.trim()) return { ok: false, error: "Name required" };
  const s = await createClient();
  const { error } = await s.from("modules").insert({ ip_id: ipId, name: name.trim() });
  if (error) return fail(error.message);
  revalidatePath("/projects", "layout");
  return { ok: true };
}

export async function deleteNode(table: "ips" | "modules", id: string): Promise<R> {
  await getProfile();
  const s = await createClient();
  const { data, error } = await s.from(table).delete().eq("id", id).select("id");
  if (error) return fail(/foreign key/i.test(error.message) ? "Tickets reference this item, so it cannot be deleted. Rename it instead." : error.message);
  if (!data?.length) return fail("permission");
  revalidatePath("/projects", "layout");
  return { ok: true };
}

export async function setMember(projectId: string, userId: string, add: boolean): Promise<R> {
  const me = await getProfile();
  const s = await createClient();
  const { error } = add
    ? await s.from("project_members").upsert({ project_id: projectId, user_id: userId, added_by: me.id })
    : await s.from("project_members").delete().eq("project_id", projectId).eq("user_id", userId);
  if (error) return fail(error.message);
  revalidatePath("/projects", "layout");
  return { ok: true };
}
