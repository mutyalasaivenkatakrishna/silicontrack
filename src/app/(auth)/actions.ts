"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string } | undefined;

async function origin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}
const clean = (v: FormDataEntryValue | null) => String(v ?? "").trim().toLowerCase();
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard");

export async function signInWithPassword(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = clean(fd.get("email"));
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Enter your company email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) return { error: "Please verify your email first – check your inbox for the activation link." };
    return { error: "Invalid email or password." };
  }
  redirect(safeNext(String(fd.get("next") ?? "")));
}

export async function sendMagicLink(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = clean(fd.get("email"));
  if (!email) return { error: "Enter your company email." };
  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${await origin()}/auth/callback?next=/dashboard` },
  });
  // Same response whether or not the account exists (avoid account enumeration).
  return { message: "If this email has an active SiliconTrack account, a sign-in link is on its way." };
}

export async function activateAccount(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = clean(fd.get("email"));
  const full_name = String(fd.get("full_name") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!email || !password) return { error: "Email and password are required." };
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))
    return { error: "Password must be at least 8 characters and contain letters and digits." };
  if (password !== confirm) return { error: "Passwords do not match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name }, emailRedirectTo: `${await origin()}/auth/callback?next=/dashboard` },
  });
  if (error) {
    if (/database error|not authori[sz]ed|allowlist/i.test(error.message))
      return { error: "This email is not on the KYROS Semi allowlist. Ask your SiliconTrack administrator to add it." };
    return { error: error.message };
  }
  return { message: "Check your inbox: we sent a verification link. Open it to activate your account, then sign in." };
}

export async function requestPasswordReset(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = clean(fd.get("email"));
  if (!email) return { error: "Enter your company email." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  return { message: "If this email has an account, a password reset link is on its way." };
}

export async function updatePassword(_: AuthState, fd: FormData): Promise<AuthState> {
  const password = String(fd.get("password") ?? "");
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))
    return { error: "Password must be at least 8 characters and contain letters and digits." };
  if (password !== String(fd.get("confirm") ?? "")) return { error: "Passwords do not match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { message: "Password updated." };
}
