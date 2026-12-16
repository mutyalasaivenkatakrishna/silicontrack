import { Logo } from "@/components/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "32px 32px" }}
        />
        <div className="relative"><Logo /></div>
        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">KYROS Semi</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight">One place for every RTL, DV and PD issue – from first failing seed to verified fix.</h1>
          <ul className="mt-6 space-y-2 text-sm text-blue-100/80">
            <li>• Full bug lifecycle with verification sign-off</li>
            <li>• Waveforms, logs and RTL evidence on every ticket</li>
            <li>• Permanent, auditable engineering discussion</li>
          </ul>
        </div>
        <p className="relative text-xs text-blue-200/50">Authorised KYROS Semi personnel only. Activity is logged.</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo dark={false} /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
