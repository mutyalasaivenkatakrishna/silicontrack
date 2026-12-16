import { notFound, redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLookups } from "@/lib/lookups";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { TicketForm } from "@/components/TicketForm";

export const metadata = { title: "Edit bug" };

export default async function EditIssue({ params }: { params: Promise<{ key: string }> }) {
  const key = (await params).key.toUpperCase();
  const [me, lookups, settings] = await Promise.all([getProfile(), getLookups(), getSettings()]);
  const supabase = await createClient();
  const { data: t } = await supabase.from("tickets").select("*, reporter:profiles!tickets_reporter_id_fkey(full_name)").eq("key", key).maybeSingle();
  if (!t) notFound();
  if (!(me.role === "admin" || me.role === "lead" || t.reporter_id === me.id || t.assignee_id === me.id)) redirect(`/issues/${key}`);
  const ticket = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v == null || typeof v === "object" ? null : String(v)])) as Record<string, string | null> & { id: string; key: string };
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader crumb={`Issues / ${key} / Edit`} title={`Edit ${key}`} />
      <p className="muted mb-4 text-xs">Every change is recorded in the ticket&apos;s activity timeline. Status and assignee are changed with the workflow buttons on the ticket page.</p>
      <TicketForm lookups={lookups} me={{ id: me.id, full_name: me.full_name }} policy={settings.attachments} dueDays={settings.dueDays}
        ticket={ticket} reporterName={(t.reporter as { full_name: string } | null)?.full_name} />
    </div>
  );
}
