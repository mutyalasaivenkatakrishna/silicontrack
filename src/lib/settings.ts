import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AttachmentPolicy } from "@/lib/attachments";

export async function getSettings() {
  const s = await createClient();
  const { data } = await s.from("app_settings").select("key,value");
  const m = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    attachments: (m.attachments ?? { max_mb: 25, allowed_extensions: ["png", "jpg", "log", "txt", "pdf", "sv", "v"] }) as AttachmentPolicy,
    dueDays: ((m.tickets as { default_due_days?: Record<string, number> })?.default_due_days ?? {}) as Record<string, number>,
    company: (m.company ?? { name: "KYROS Semi" }) as { name: string; app_name?: string; tagline?: string },
  };
}
