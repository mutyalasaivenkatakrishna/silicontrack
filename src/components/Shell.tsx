"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Menu, Moon, Search, Sun, LogOut } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { Avatar } from "@/components/ui";
import { ROLE_LABELS, type AppRole } from "@/lib/constants";

type Me = { full_name: string; email: string; role: AppRole };

export function Shell({ me, unread, children }: { me: Me; unread: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const router = useRouter();
  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("st-theme", dark ? "dark" : "light");
  };
  return (
    <div className="min-h-screen">
      <Sidebar isAdmin={me.role === "admin"} unread={unread} open={open} onNavigate={() => setOpen(false)} />
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-navy-700 dark:bg-navy-900/90">
          <button className="btn-secondary btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-4 w-4" /></button>
          <form
            className="relative max-w-md flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q");
              router.push(`/issues?q=${encodeURIComponent(String(q ?? ""))}`);
            }}>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input name="q" className="input pl-8" placeholder="Search bugs, BUG-0123, testcase, assertion…" />
          </form>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={toggleTheme} className="btn-secondary btn-sm h-8 w-8 p-0" aria-label="Toggle dark mode">
              <Sun className="hidden h-4 w-4 dark:block" /><Moon className="h-4 w-4 dark:hidden" />
            </button>
            <Link href="/notifications" className="btn-secondary btn-sm relative h-8 w-8 p-0" aria-label="Notifications">
              <Bell className="h-4 w-4" />
              {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-navy-800">
                <Avatar name={me.full_name} size="h-7 w-7 text-[11px]" />
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block text-xs font-medium">{me.full_name}</span>
                  <span className="muted block text-[10px]">{ROLE_LABELS[me.role]}</span>
                </span>
              </button>
              {menu && (
                <div className="card absolute right-0 mt-1 w-56 p-1 text-sm shadow-lg" onMouseLeave={() => setMenu(false)}>
                  <p className="muted truncate px-2 py-1.5 text-xs">{me.email}</p>
                  <Link href="/settings" className="block rounded px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-navy-800" onClick={() => setMenu(false)}>Settings</Link>
                  <form action="/auth/signout" method="post">
                    <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-rose-600 hover:bg-slate-100 dark:hover:bg-navy-800"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
