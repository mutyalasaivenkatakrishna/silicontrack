import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Issues a short-lived signed URL after RLS confirms the user may read the attachment.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: att } = await supabase.from("ticket_attachments").select("storage_path,file_name").eq("id", id).maybeSingle();
  if (!att) return new NextResponse("Not found", { status: 404 });
  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage.from("attachments")
    .createSignedUrl(att.storage_path, 60, download ? { download: att.file_name } : undefined);
  if (error || !data) return new NextResponse("Could not create link", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
