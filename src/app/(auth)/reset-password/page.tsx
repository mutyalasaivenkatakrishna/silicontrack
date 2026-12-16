import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "@/components/AuthForms";
export const metadata = { title: "Choose a new password" };
export default async function Page() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=link");
  return (
    <div className="space-y-4">
      <div><h2 className="text-xl font-semibold">Choose a new password</h2><p className="muted mt-1 text-sm">{user.email}</p></div>
      <NewPasswordForm redirectTo="/dashboard" />
    </div>
  );
}
