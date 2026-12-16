"use client";
import { useState, useTransition } from "react";
import { saveProfile } from "@/app/(app)/settings/actions";
import { NOTIFICATION_TYPES } from "@/lib/constants";

export function SettingsForm({ name, prefs }: { name: string; prefs: Record<string, boolean> }) {
  const [msg, setMsg] = useState<{ error?: string; message?: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form action={(fd) => start(async () => setMsg(await saveProfile(fd)))} className="space-y-5">
      <div><label className="label">Display name</label><input className="input max-w-sm" name="full_name" defaultValue={name} /></div>
      <div id="notifications">
        <h3 className="mb-2 text-sm font-semibold">In-app notifications – notify me when…</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(NOTIFICATION_TYPES).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={`pref_${k}`} defaultChecked={prefs[k] !== false} /> {l}</label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="pref_email" defaultChecked={prefs.email !== false} /> Also send these to my email</label>
      </div>
      {msg?.error && <p className="text-sm text-rose-600">{msg.error}</p>}
      {msg?.message && <p className="text-sm text-emerald-600">{msg.message}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
