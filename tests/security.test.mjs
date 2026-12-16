// Integration tests for database security rules. Run against a LOCAL Supabase with demo seed:
//   node --env-file=.env.local tests/security.test.mjs
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const svc = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const D = "demo.kyrossemi.test", PW = process.env.DEMO_PASSWORD || "Demo12345";
async function as(local) {
  const c = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email: `${local}@${D}`, password: PW });
  if (error) throw error;
  c.uid = data.user.id;
  return c;
}
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log("  ✓", name); }
  catch (e) { fail++; console.log("  ✗", name, "\n     ", e.message); }
}

const anonC = createClient(url, anon, { auth: { persistSession: false } });
const dv = await as("arjun.dv"), rtl = await as("karthik.rtl"), lead = await as("priya.lead"), admin = await as("admin");
const { data: [open] } = await svc.from("tickets").select("*").eq("status", "ASSIGNED").eq("assignee_id", rtl.uid).limit(1);
const { data: [unassigned] } = await svc.from("tickets").select("*").is("assignee_id", null).limit(1);

await test("non-allowlisted email cannot sign up", async () => {
  const { error } = await anonC.auth.signUp({ email: "intruder@gmail.com", password: "Passw0rd123" });
  assert.ok(error, "signup should fail");
});
await test("anonymous users cannot read tickets", async () => {
  const { data } = await anonC.from("tickets").select("id");
  assert.equal((data || []).length, 0);
});
await test("engineers can read tickets", async () => {
  const { data, error } = await dv.from("tickets").select("id");
  assert.ifError(error); assert.ok(data.length >= 10);
});
await test("direct status update is blocked (must use workflow)", async () => {
  const { error } = await rtl.from("tickets").update({ status: "CLOSED" }).eq("id", open.id);
  assert.ok(error, "expected permission error");
});
await test("RTL engineer cannot close a ticket", async () => {
  const { error } = await rtl.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "CLOSED" });
  assert.match(error?.message ?? "", /not allowed|cannot/);
});
await test("non-assignee RTL cannot start work on someone else's ticket", async () => {
  const other = await as("sneha.rtl");
  const { error } = await other.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "IN_PROGRESS" });
  assert.match(error?.message ?? "", /assignee/);
});
await test("FIXED requires a comment", async () => {
  await rtl.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "IN_PROGRESS" });
  const { error } = await rtl.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "FIXED" });
  assert.match(error?.message ?? "", /comment is required/);
});
await test("assignee fixes, DV verifies and closes, history recorded", async () => {
  let r = await rtl.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "FIXED", p_comment: "fixed in r2", p_fixed_in_revision: "r2" });
  assert.ifError(r.error);
  r = await dv.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "VERIFIED" }); assert.ifError(r.error);
  r = await dv.rpc("change_ticket_status", { p_ticket_id: open.id, p_to: "CLOSED" }); assert.ifError(r.error);
  const { data } = await dv.from("ticket_status_history").select("to_status").eq("ticket_id", open.id);
  assert.deepEqual(data.map((h) => h.to_status).slice(-3), ["FIXED", "VERIFIED", "CLOSED"]);
});
await test("reporter receives 'ready for verification' notification", async () => {
  const { data } = await svc.from("notifications").select("type,user_id").eq("ticket_id", open.id).eq("type", "ready_for_verification");
  assert.ok(data.some((n) => n.user_id === open.reporter_id));
});
await test("DV engineer cannot reassign an assigned ticket; lead can", async () => {
  const { data: [t] } = await svc.from("tickets").select("*").eq("status", "ASSIGNED").limit(1);
  const bad = await dv.rpc("assign_ticket", { p_ticket_id: t.id, p_assignee: dv.uid });
  if (t.reporter_id !== dv.uid || t.assignee_id) assert.ok(bad.error);
  const ok = await lead.rpc("assign_ticket", { p_ticket_id: t.id, p_assignee: rtl.uid, p_note: "please take" });
  assert.ifError(ok.error);
});
await test("reporter can assign their own unassigned bug", async () => {
  const rep = unassigned.reporter_id === dv.uid ? dv : await as("neha.dv");
  const { error } = await rep.rpc("assign_ticket", { p_ticket_id: unassigned.id, p_assignee: rtl.uid });
  assert.ifError(error);
});
await test("users cannot change their own role", async () => {
  const { error } = await dv.from("profiles").update({ role: "admin" }).eq("id", dv.uid);
  assert.ok(error);
});
await test("non-admin cannot edit the allowlist", async () => {
  const { error } = await lead.from("allowed_emails").insert({ email: "x@kyros.test", role: "admin" });
  assert.ok(error);
});
await test("comments are append-only (no edit, no delete)", async () => {
  const { data: [c] } = await dv.from("ticket_comments").insert({ ticket_id: open.id, author_id: dv.uid, body: "hello @karthik.rtl" }).select();
  const u = await dv.from("ticket_comments").update({ body: "changed" }).eq("id", c.id);
  assert.ok(u.error);
  await dv.from("ticket_comments").delete().eq("id", c.id);
  const { data: still } = await svc.from("ticket_comments").select("body").eq("id", c.id).single();
  assert.equal(still.body, "hello @karthik.rtl");
});
await test("@mention creates a mention notification", async () => {
  const { data } = await svc.from("notifications").select("type").eq("user_id", rtl.uid).eq("type", "mention");
  assert.ok(data.length >= 1);
});
await test("users only see their own notifications", async () => {
  const { data } = await rtl.from("notifications").select("user_id");
  assert.ok(data.length > 0 && data.every((n) => n.user_id === rtl.uid));
});
await test("non-admin cannot read audit log; admin can", async () => {
  const a = await dv.from("audit_logs").select("id"); assert.equal(a.data.length, 0);
  const b = await admin.from("audit_logs").select("id"); assert.ok(b.data.length > 0);
});
await test("dashboard & report aggregates work", async () => {
  const d = await dv.rpc("dashboard_stats"); assert.ifError(d.error); assert.ok(d.data.total >= 10);
  const r = await lead.rpc("report_stats", {}); assert.ifError(r.error); assert.ok(r.data.per_engineer.length > 0);
});
await test("cannot remove the last admin", async () => {
  const { error } = await admin.from("allowed_emails").update({ role: "lead" }).eq("email", `admin@${D}`);
  assert.match(error?.message ?? "", /At least one active administrator/);
});
await test("deactivated user loses all access", async () => {
  const pd = await as("vikram.pd");
  let r = await admin.from("allowed_emails").update({ active: false }).eq("email", `vikram.pd@${D}`); assert.ifError(r.error);
  const { data } = await pd.from("tickets").select("id");
  assert.equal(data?.length ?? 0, 0);
  await admin.from("allowed_emails").update({ active: true }).eq("email", `vikram.pd@${D}`);
});
await test("attachments bucket is private", async () => {
  const { error } = await anonC.storage.from("attachments").upload(`${open.id}/x.txt`, new Blob(["x"]));
  assert.ok(error);
});
await test("engineer can upload evidence to a ticket folder", async () => {
  const path = `${open.id}/${crypto.randomUUID()}-sim.log`;
  const up = await dv.storage.from("attachments").upload(path, new Blob(["UVM_ERROR ..."], { type: "text/plain" }));
  assert.ifError(up.error);
  const ins = await dv.from("ticket_attachments").insert({ ticket_id: open.id, uploaded_by: dv.uid, kind: "sim_log", file_name: "sim.log", storage_path: path, size_bytes: 13 });
  assert.ifError(ins.error);
  const del = await dv.storage.from("attachments").remove([path]);
  const { data: still } = await svc.storage.from("attachments").list(open.id);
  assert.ok(still.some((f) => path.endsWith(f.name)), "evidence must not be deletable");
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
