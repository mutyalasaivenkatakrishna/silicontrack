"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { NOTIFICATION_TYPES } from "@/lib/constants";

export async function saveProfile(fd: FormData) {
  const me = await getProfile();
  const s = await createClient();
  const full_name = String(fd.get("full_name") ?? "").trim().slice(0, 120);
  const prefs: Record<string, boolean> = {};
  for (const k of [...Object.keys(NOTIFICATION_TYPES), "email"]) prefs[k] = fd.get(`pref_${k}`) === "on";
  const { error } = await s.from("profiles").update({ ...(full_name ? { full_name } : {}), notification_prefs: prefs }).eq("id", me.id);
  revalidatePath("/", "layout");
  return error ? { error: error.message } : { message: "Settings saved." };
}
