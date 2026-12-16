import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function sendViaResend(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM; // e.g. "SiliconTrack <silicontrack@yourdomain.com>"
  if (!key || !from) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  return res.ok;
}

/**
 * Sends e-mail copies of recent in-app notifications (if RESEND_API_KEY + EMAIL_FROM are set).
 * Notifications are created by database triggers; this only delivers them by e-mail.
 */
export async function flushNotificationEmails() {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return;
  const db = createAdminClient();
  if (!db) return;
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { data } = await db
    .from("notifications")
    .select("id, title, body, ticket:tickets(key), user:profiles!notifications_user_id_fkey(email, full_name, notification_prefs, active)")
    .is("emailed_at", null)
    .gte("created_at", since)
    .limit(50);
  for (const n of data ?? []) {
    const user = n.user as unknown as { email: string; full_name: string; notification_prefs: Record<string, boolean>; active: boolean } | null;
    const ticket = n.ticket as unknown as { key: string } | null;
    // mark first to avoid double sends when two requests flush at once
    const { data: claimed } = await db.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id).is("emailed_at", null).select("id");
    if (!claimed?.length || !user?.active || user.notification_prefs?.email === false) continue;
    const link = ticket ? `${SITE}/issues/${ticket.key}` : `${SITE}/notifications`;
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px">
      <div style="background:#0b1b33;color:#fff;padding:12px 16px;font-weight:600">SiliconTrack · KYROS Semi</div>
      <div style="padding:16px;border:1px solid #e2e8f0;border-top:0">
        <p style="margin:0 0 8px;font-size:15px;font-weight:600">${esc(n.title)}</p>
        ${n.body ? `<p style="white-space:pre-wrap;color:#334155;font-size:14px">${esc(n.body)}</p>` : ""}
        <p><a href="${link}" style="background:#1d4ed8;color:#fff;padding:8px 14px;text-decoration:none;border-radius:6px;font-size:14px">Open in SiliconTrack</a></p>
        <p style="color:#94a3b8;font-size:12px">Change e-mail preferences under Settings → Notifications.</p>
      </div></div>`;
    await sendViaResend(user.email, `[SiliconTrack] ${n.title}`, html).catch(() => false);
  }
}
