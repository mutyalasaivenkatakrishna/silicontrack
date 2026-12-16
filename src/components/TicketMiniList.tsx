import Link from "next/link";
import type { TicketRow } from "@/lib/queries";
import { SeverityBadge, StatusBadge, Avatar } from "@/components/ui";
import { isOverdue, timeAgo, fmtDate } from "@/lib/utils";

export function TicketMiniList({ rows, empty, showDue }: { rows: TicketRow[]; empty: string; showDue?: boolean }) {
  if (!rows.length) return <p className="muted px-4 py-6 text-center text-sm">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-navy-800">
      {rows.map((t) => (
        <li key={t.id}>
          <Link href={`/issues/${t.key}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-navy-800/60">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-brand-600 dark:text-blue-400">{t.key}</span>
                <SeverityBadge code={t.severity} />
              </div>
              <p className="mt-0.5 truncate text-sm font-medium">{t.title}</p>
              <p className="muted truncate text-xs">
                {t.project?.code}{t.ip ? ` / ${t.ip.name}` : ""}{t.module ? ` / ${t.module.name}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <StatusBadge status={t.status} />
              <span className="flex items-center gap-1.5 text-[11px]">
                {showDue && t.due_date ? (
                  <span className={isOverdue(t.due_date, t.status) ? "font-medium text-rose-600" : "muted"}>Due {fmtDate(t.due_date)}</span>
                ) : (
                  <span className="muted">{timeAgo(t.updated_at)}</span>
                )}
                {t.assignee && <Avatar name={t.assignee.full_name} size="h-4 w-4 text-[8px]" />}
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
