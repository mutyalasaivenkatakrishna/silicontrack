import { getProfile } from "@/lib/auth";
import { getLookups } from "@/lib/lookups";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { TicketForm } from "@/components/TicketForm";

export const metadata = { title: "Raise a Bug" };

export default async function NewIssue() {
  const [me, lookups, settings] = await Promise.all([getProfile(), getLookups(), getSettings()]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader crumb="Workspace / Raise a Bug" title="Raise a new bug" />
      {lookups.projects.length === 0 ? (
        <div className="card p-6 text-sm">No projects exist yet. An Admin or Lead must create a project under <b>Projects</b> first.</div>
      ) : (
        <TicketForm lookups={lookups} me={{ id: me.id, full_name: me.full_name }} policy={settings.attachments} dueDays={settings.dueDays} />
      )}
    </div>
  );
}
