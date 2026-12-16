export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="7" y="7" width="18" height="18" rx="3" fill="#2563eb" />
      <rect x="11" y="11" width="10" height="10" rx="1.5" fill="#0b1b33" />
      <path d="M13 16h2l1-2 1.5 4 1-2H20" stroke="#60a5fa" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {[10, 14, 18, 22].map((v) => (
        <g key={v} stroke="#93c5fd" strokeWidth="1.5" strokeLinecap="round">
          <line x1={v} y1="3" x2={v} y2="7" />
          <line x1={v} y1="25" x2={v} y2="29" />
          <line x1="3" y1={v} x2="7" y2={v} />
          <line x1="25" y1={v} x2="29" y2={v} />
        </g>
      ))}
    </svg>
  );
}

export function Logo({ dark = true }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-tight">
        <div className={`text-[15px] font-semibold tracking-tight ${dark ? "text-white" : "text-slate-900 dark:text-white"}`}>SiliconTrack</div>
        <div className={`text-[10.5px] ${dark ? "text-blue-200/70" : "text-slate-500"}`}>Engineering Issue Management</div>
      </div>
    </div>
  );
}
