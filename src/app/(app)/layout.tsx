import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Shell } from "@/components/Shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getProfile();
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return (
    <Shell me={{ full_name: me.full_name, email: me.email, role: me.role }} unread={count ?? 0}>
      {children}
    </Shell>
  );
}
