import { LogoMark } from "@/components/Logo";
export const metadata = { title: "Access denied" };
export default function Page() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <LogoMark className="mx-auto h-10 w-10" />
        <h1 className="mt-4 text-lg font-semibold">Your SiliconTrack access is not active</h1>
        <p className="muted mt-2 text-sm">Your account has been deactivated or is not on the KYROS Semi allowlist. Contact your SiliconTrack administrator.</p>
        <form action="/auth/signout" method="post" className="mt-6"><button className="btn-secondary">Sign out</button></form>
      </div>
    </div>
  );
}
