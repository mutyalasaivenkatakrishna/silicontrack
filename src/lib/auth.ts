import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/constants";

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  handle: string;
  role: AppRole;
  team: string | null;
  active: boolean;
  notification_prefs: Record<string, boolean>;
};

/** Returns the signed-in, active profile or redirects. Cached per request. */
export const getProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile || !profile.active) redirect("/access-denied");
  return profile as Profile;
});

export async function requireRole(roles: AppRole[]) {
  const p = await getProfile();
  if (!roles.includes(p.role)) redirect("/dashboard?denied=1");
  return p;
}

export const isLeadOrAdmin = (p: Profile) => p.role === "admin" || p.role === "lead";
