import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { NotificationList, type N } from "@/components/NotificationList";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function Notifications({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const s = await createClient();
  let q = s.from("notifications").select("id,type,title,body,read_at,created_at,ticket:tickets(key),actor:profiles!notifications_actor_id_fkey(full_name)")
    .order("created_at", { ascending: false }).limit(200);
  if (filter === "unread") q = q.is("read_at", null);
  if (filter === "mentions") q = q.eq("type", "mention");
  const { data } = await q;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader crumb="Workspace / Notifications" title="Notifications" actions={<Link href="/settings#notifications" className="btn-secondary">Preferences</Link>} />
      <div className="mb-3 flex gap-1 text-sm">
        {[["", "All"], ["unread", "Unread"], ["mentions", "Mentions"]].map(([k, l]) => (
          <Link key={k} href={k ? `/notifications?filter=${k}` : "/notifications"}
            className={cn("rounded-md px-3 py-1.5", (filter ?? "") === k ? "bg-navy-900 text-white dark:bg-white dark:text-navy-900" : "hover:bg-slate-100 dark:hover:bg-navy-800")}>{l}</Link>
        ))}
      </div>
      <NotificationList items={(data ?? []) as unknown as N[]} />
    </div>
  );
}
