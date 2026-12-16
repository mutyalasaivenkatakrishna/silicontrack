import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { SettingsForm } from "@/components/SettingsForm";
import { NewPasswordForm } from "@/components/AuthForms";
import { ROLE_LABELS } from "@/lib/constants";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const me = await getProfile();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader crumb="Administration / Settings" title="Settings" />
      <section className="card"><div className="card-h">Account</div>
        <dl className="grid gap-2 p-4 text-sm sm:grid-cols-2">
          <div><dt className="muted text-xs">Email</dt><dd>{me.email}</dd></div>
          <div><dt className="muted text-xs">Mention handle</dt><dd className="font-mono">@{me.handle}</dd></div>
          <div><dt className="muted text-xs">Role</dt><dd>{ROLE_LABELS[me.role]}</dd></div>
          <div><dt className="muted text-xs">Team</dt><dd>{me.team ?? "—"}</dd></div>
        </dl>
        <p className="muted px-4 pb-4 text-xs">Role and team are managed by an administrator. Use the moon/sun button in the top bar for dark mode.</p>
      </section>
      <section className="card"><div className="card-h">Profile &amp; notifications</div>
        <div className="p-4"><SettingsForm name={me.full_name} prefs={me.notification_prefs ?? {}} /></div></section>
      <section className="card"><div className="card-h">Change password</div>
        <div className="max-w-sm p-4"><NewPasswordForm /></div></section>
    </div>
  );
}
