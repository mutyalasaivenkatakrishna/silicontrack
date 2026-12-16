"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AtSign, Bell, CheckCheck, Clock, FlaskConical, MessageSquare, RotateCcw, UserPlus, XCircle, ArrowRight, Sparkles } from "lucide-react";
import { markRead } from "@/app/(app)/notifications/actions";
import { Avatar } from "@/components/ui";
import { cn, timeAgo } from "@/lib/utils";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  assigned: UserPlus, comment: MessageSquare, mention: AtSign, status: ArrowRight, reopened: RotateCcw,
  ready_for_verification: FlaskConical, overdue: Clock, closed: XCircle, new_ticket: Sparkles,
};

export type N = { id: string; type: string; title: string; body: string | null; read_at: string | null; created_at: string; ticket: { key: string } | null; actor: { full_name: string } | null };

export function NotificationList({ items }: { items: N[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="card overflow-hidden">
      <div className="card-h">
        <span>{unread} unread</span>
        <button className="btn-secondary btn-sm" disabled={!unread || pending} onClick={() => start(async () => { await markRead("all"); router.refresh(); })}>
          <CheckCheck className="h-3.5 w-3.5" /> Mark all as read</button>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-navy-800">
        {items.map((n) => {
          const Icon = ICON[n.type] ?? Bell;
          return (
            <li key={n.id} className={cn(!n.read_at && "bg-blue-50/60 dark:bg-blue-500/5")}>
              <Link href={n.ticket ? `/issues/${n.ticket.key}` : "#"} onClick={() => !n.read_at && markRead([n.id])}
                className="flex gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-navy-800/50">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-300"><Icon className="h-3.5 w-3.5" /></span>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                  {n.body && <p className="muted line-clamp-2 text-xs">{n.body}</p>}
                  <p className="muted mt-0.5 flex items-center gap-1 text-[11px]">{n.actor && <><Avatar name={n.actor.full_name} size="h-4 w-4 text-[8px]" /> {n.actor.full_name} ·</>} {timeAgo(n.created_at)}</p>
                </div>
                {!n.read_at && <span className="mt-2 h-2 w-2 rounded-full bg-brand-500" />}
              </Link>
            </li>
          );
        })}
        {items.length === 0 && <li className="muted px-4 py-10 text-center text-sm">You&apos;re all caught up.</li>}
      </ul>
    </div>
  );
}
