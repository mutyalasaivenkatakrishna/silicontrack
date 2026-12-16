import Link from "next/link";
import { cn, initials } from "@/lib/utils";
import { STATUS_SHORT, STATUS_STYLES, type TicketStatus, ROLE_SHORT, type AppRole } from "@/lib/constants";

export function StatusBadge({ status, long = false }: { status: TicketStatus; long?: boolean }) {
  return (
    <span className={cn("badge", STATUS_STYLES[status])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {long ? STATUS_SHORT[status] : STATUS_SHORT[status]}
    </span>
  );
}

const SEV: Record<string, string> = {
  CRITICAL: "bg-red-600 text-white ring-red-700/30",
  HIGH: "bg-orange-100 text-orange-800 ring-orange-600/30 dark:bg-orange-500/15 dark:text-orange-300",
  MEDIUM: "bg-yellow-50 text-yellow-800 ring-yellow-600/30 dark:bg-yellow-500/10 dark:text-yellow-300",
  LOW: "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300",
};
export function SeverityBadge({ code, label }: { code: string; label?: string }) {
  return <span className={cn("badge", SEV[code] ?? SEV.LOW)}>{label ?? code.charAt(0) + code.slice(1).toLowerCase()}</span>;
}

const PRI: Record<string, string> = {
  P0: "text-red-700 ring-red-600/30 dark:text-red-300",
  P1: "text-orange-700 ring-orange-600/30 dark:text-orange-300",
  P2: "text-blue-700 ring-blue-600/30 dark:text-blue-300",
  P3: "text-slate-600 ring-slate-500/30 dark:text-slate-300",
};
export function PriorityBadge({ code }: { code: string }) {
  return <span className={cn("badge bg-transparent font-mono", PRI[code] ?? PRI.P3)}>{code}</span>;
}

export function RoleBadge({ role }: { role: AppRole }) {
  return <span className="badge bg-slate-50 text-slate-600 ring-slate-300 dark:bg-navy-800 dark:text-slate-300 dark:ring-navy-700">{ROLE_SHORT[role]}</span>;
}

const AV = ["bg-blue-600", "bg-emerald-600", "bg-violet-600", "bg-amber-600", "bg-rose-600", "bg-cyan-700", "bg-indigo-600"];
export function Avatar({ name, size = "h-6 w-6 text-[10px]" }: { name?: string | null; size?: string }) {
  const i = name ? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length : 0;
  return (
    <span title={name ?? ""} className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", size, AV[i])}>
      {initials(name)}
    </span>
  );
}

export function Person({ name }: { name?: string | null }) {
  if (!name) return <span className="muted italic">Unassigned</span>;
  return <span className="inline-flex items-center gap-1.5"><Avatar name={name} /><span className="truncate">{name}</span></span>;
}

export function PageHeader({ title, crumb, actions }: { title: string; crumb?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {crumb && <p className="muted text-xs">{crumb}</p>}
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="muted px-4 py-8 text-center text-sm">{children}</div>;
}

export function TicketLink({ k, className }: { k: string; className?: string }) {
  return <Link href={`/issues/${k}`} className={cn("font-mono text-xs font-semibold text-brand-600 hover:underline dark:text-blue-400", className)}>{k}</Link>;
}
