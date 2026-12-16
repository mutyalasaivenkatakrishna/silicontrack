"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function Tabs({ tabs, initial }: { tabs: { id: string; label: string; count?: number; content: React.ReactNode }[]; initial?: string }) {
  const [active, setActive] = useState(initial ?? tabs[0]!.id);
  return (
    <div className="card">
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-2 dark:border-navy-700">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setActive(t.id)}
            className={cn("whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-medium",
              active === t.id ? "border-brand-600 text-brand-600 dark:text-blue-400" : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200")}>
            {t.label}{t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-[10px] dark:bg-navy-800">{t.count}</span>}
          </button>
        ))}
      </div>
      <div className="p-4">{tabs.find((t) => t.id === active)?.content}</div>
    </div>
  );
}
