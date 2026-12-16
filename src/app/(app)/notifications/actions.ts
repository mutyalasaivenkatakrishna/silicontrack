"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

export async function markRead(ids: string[] | "all") {
  const me = await getProfile();
  const s = await createClient();
  let q = s.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  if (ids !== "all") q = q.in("id", ids);
  await q;
  revalidatePath("/", "layout");
}
