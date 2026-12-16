"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, ListTodo, Bug, ClipboardCheck, FolderTree, BarChart3, Bell, Users, ShieldCheck, Settings,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

const WORKSPACE = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/issues", label: "All Issues", icon: ListTodo },
  { href: "/issues/new", label: "Raise a Bug", icon: Bug },
  { href: "/my-tasks", label: "My Tasks", icon: ClipboardCheck },
  { href: "/projects", label: "Projects", icon: FolderTree },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
];

export function Sidebar({ isAdmin, unread, open, onNavigate }: { isAdmin: boolean; unread: number; open?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const active = (href: string) =>
    href === "/issues" ? path === "/issues" || (/^\/issues\/(?!new)/.test(path)) : path === href || path.startsWith(href + "/");
  const item = (n: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }) => (
    <Link key={n.href} href={n.href} onClick={onNavigate}
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
        active(n.href) ? "bg-white/10 text-white" : "text-blue-100/70 hover:bg-white/5 hover:text-white",
      )}>
      <n.icon className="h-4 w-4" />
      <span className="flex-1">{n.label}</span>
      {n.href === "/notifications" && unread > 0 && (
        <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>
      )}
    </Link>
  );
  return (
    <aside className={cn(
      "fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-navy-900 transition-transform lg:translate-x-0",
      open ? "translate-x-0" : "-translate-x-full",
    )}>
      <div className="px-4 pb-3 pt-4">
        <Logo />
        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Online · KYROS Semi
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        <div>
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-200/40">Workspace</p>
          <div className="space-y-0.5">{WORKSPACE.map(item)}</div>
        </div>
        <div>
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-blue-200/40">Administration</p>
          <div className="space-y-0.5">
            {item({ href: "/team", label: "Team Members", icon: Users })}
            {isAdmin && item({ href: "/admin", label: "Admin Console", icon: ShieldCheck })}
            {item({ href: "/settings", label: "Settings", icon: Settings })}
          </div>
        </div>
      </nav>
      <p className="px-5 py-3 text-[10px] text-blue-200/30">SiliconTrack v1.0</p>
    </aside>
  );
}
