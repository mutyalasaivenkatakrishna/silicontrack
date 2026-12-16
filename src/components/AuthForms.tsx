"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  signInWithPassword, sendMagicLink, activateAccount, requestPasswordReset, updatePassword, type AuthState,
} from "@/app/(auth)/actions";

function Alert({ state }: { state: AuthState }) {
  if (!state) return null;
  if (state.error) return <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{state.error}</p>;
  if (state.message) return <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{state.message}</p>;
  return null;
}

export function LoginForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [pwState, pwAction, pwPending] = useActionState(signInWithPassword, undefined);
  const [linkState, linkAction, linkPending] = useActionState(sendMagicLink, undefined);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Sign in</h2>
        <p className="muted mt-1 text-sm">Use your KYROS Semi company email.</p>
      </div>
      <div className="grid grid-cols-2 rounded-md bg-slate-100 p-1 text-sm dark:bg-navy-800">
        {(["password", "link"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`rounded px-2 py-1.5 font-medium ${mode === m ? "bg-white shadow-xs dark:bg-navy-900" : "text-slate-500"}`}>
            {m === "password" ? "Password" : "Email link"}
          </button>
        ))}
      </div>
      {mode === "password" ? (
        <form action={pwAction} className="space-y-4">
          <input type="hidden" name="next" value={next ?? "/dashboard"} />
          <div><label className="label" htmlFor="email">Company email</label>
            <input className="input" id="email" name="email" type="email" autoComplete="email" required placeholder="name@kyros-semi.com" /></div>
          <div>
            <div className="flex items-center justify-between"><label className="label" htmlFor="password">Password</label>
              <Link href="/forgot-password" className="link mb-1 text-xs">Forgot password?</Link></div>
            <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <Alert state={pwState} />
          <button className="btn-primary w-full" disabled={pwPending}>{pwPending ? "Signing in…" : "Sign in"}</button>
        </form>
      ) : (
        <form action={linkAction} className="space-y-4">
          <div><label className="label" htmlFor="email2">Company email</label>
            <input className="input" id="email2" name="email" type="email" autoComplete="email" required placeholder="name@kyros-semi.com" /></div>
          <Alert state={linkState} />
          <button className="btn-primary w-full" disabled={linkPending}>{linkPending ? "Sending…" : "Email me a sign-in link"}</button>
        </form>
      )}
      <p className="muted text-center text-sm">First time here? <Link className="link" href="/activate">Activate your account</Link></p>
    </div>
  );
}

export function ActivateForm() {
  const [state, action, pending] = useActionState(activateAccount, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Activate your account</h2>
        <p className="muted mt-1 text-sm">Only company emails added by an administrator can be activated. You&apos;ll receive a verification email.</p>
      </div>
      <div><label className="label">Full name</label><input className="input" name="full_name" required autoComplete="name" /></div>
      <div><label className="label">Company email</label><input className="input" name="email" type="email" required autoComplete="email" /></div>
      <div><label className="label">Password</label><input className="input" name="password" type="password" required minLength={8} autoComplete="new-password" />
        <p className="muted mt-1 text-xs">At least 8 characters, letters and digits.</p></div>
      <div><label className="label">Confirm password</label><input className="input" name="confirm" type="password" required autoComplete="new-password" /></div>
      <Alert state={state} />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Activating…" : "Activate account"}</button>
      <p className="muted text-center text-sm">Already active? <Link className="link" href="/login">Sign in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="space-y-4">
      <div><h2 className="text-xl font-semibold">Reset password</h2>
        <p className="muted mt-1 text-sm">We&apos;ll email you a secure link to choose a new password.</p></div>
      <div><label className="label">Company email</label><input className="input" name="email" type="email" required /></div>
      <Alert state={state} />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
      <p className="muted text-center text-sm"><Link className="link" href="/login">Back to sign in</Link></p>
    </form>
  );
}

export function NewPasswordForm({ redirectTo }: { redirectTo?: string }) {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <div><label className="label">New password</label><input className="input" name="password" type="password" required minLength={8} autoComplete="new-password" /></div>
      <div><label className="label">Confirm new password</label><input className="input" name="confirm" type="password" required autoComplete="new-password" /></div>
      <Alert state={state} />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
      {state?.message && redirectTo && <Link className="btn-secondary w-full" href={redirectTo}>Continue</Link>}
    </form>
  );
}
