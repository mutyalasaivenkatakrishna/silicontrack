import { LoginForm } from "@/components/AuthForms";
export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      {error && <p className="mb-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error === "link" ? "That link is invalid or has expired. Please request a new one." : error}</p>}
      <LoginForm next={next} />
    </>
  );
}
