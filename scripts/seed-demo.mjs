#!/usr/bin/env node
// Seeds DEMO users, projects and tickets. Development / demo environments ONLY.
// Usage:  DEMO_SEED=yes node --env-file=.env.local scripts/seed-demo.mjs
// All demo accounts use the reserved ".test" domain and the password in DEMO_PASSWORD.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (process.env.DEMO_SEED !== "yes") {
  console.error("Refusing to run: set DEMO_SEED=yes. Never run this against production.");
  process.exit(1);
}
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}
const password = process.env.DEMO_PASSWORD || "Demo12345";
const db = createClient(url, serviceKey, { auth: { persistSession: false } });
const D = "demo.kyrossemi.test";

const people = [
  { key: "admin", email: `admin@${D}`, full_name: "Demo Admin", role: "admin", team: "CAD / Admin" },
  { key: "lead", email: `priya.lead@${D}`, full_name: "Priya Raman", role: "lead", team: "SoC Verification" },
  { key: "dv1", email: `arjun.dv@${D}`, full_name: "Arjun Mehta", role: "dv_engineer", team: "IP Verification" },
  { key: "dv2", email: `neha.dv@${D}`, full_name: "Neha Kulkarni", role: "dv_engineer", team: "SoC Verification" },
  { key: "rtl1", email: `karthik.rtl@${D}`, full_name: "Karthik Iyer", role: "rtl_engineer", team: "RTL Design" },
  { key: "rtl2", email: `sneha.rtl@${D}`, full_name: "Sneha Reddy", role: "rtl_engineer", team: "RTL Design" },
  { key: "pd1", email: `vikram.pd@${D}`, full_name: "Vikram Nair", role: "pd_engineer", team: "Physical Design" },
];

async function must(p) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

const ids = {};
for (const p of people) {
  await must(db.from("allowed_emails").upsert({ email: p.email, role: p.role, full_name: p.full_name, team: p.team }));
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let user = list.users.find((u) => u.email === p.email);
  if (!user) {
    user = (await must(db.auth.admin.createUser({ email: p.email, password, email_confirm: true }))).user;
  }
  ids[p.key] = user.id;
}
console.log("✓ demo users");

const existing = await must(db.from("projects").select("id").limit(1));
if (existing.length) {
  console.log("Projects already exist – skipping project/ticket seed.");
  process.exit(0);
}

async function project(code, name, description, lead, ips) {
  const [p] = await must(db.from("projects").insert({ code, name, description, lead_id: ids[lead], created_by: ids.admin }).select());
  await must(db.from("project_members").insert(Object.values(ids).map((u) => ({ project_id: p.id, user_id: u }))));
  const out = { id: p.id, ips: {} };
  for (const [ipName, owner, mods] of ips) {
    const [ip] = await must(db.from("ips").insert({ project_id: p.id, name: ipName, owner_id: ids[owner] }).select());
    out.ips[ipName] = { id: ip.id, mods: {} };
    for (const m of mods) {
      const [mod] = await must(db.from("modules").insert({ ip_id: ip.id, name: m }).select());
      out.ips[ipName].mods[m] = mod.id;
    }
  }
  return out;
}

const usb = await project("USB2", "USB 2.0 Controller", "USB 2.0 device controller – full-speed / high-speed", "lead", [
  ["USB Protocol Layer", "rtl1", ["Packet Assembler", "Bus Turnaround", "RX Controller", "TX Controller", "FSM Controller"]],
  ["UTMI Interface", "rtl2", ["Line State Decoder", "Clock Recovery"]],
]);
const soc = await project("SOCV", "SoC Verification", "Top-level SoC verification of peripheral subsystem", "lead", [
  ["AES", "rtl2", ["Key Expansion", "Round Engine"]],
  ["I2C", "rtl1", ["Master FSM", "Clock Stretching"]],
  ["UART", "rtl1", ["Baud Generator", "RX FIFO"]],
  ["MMU", "rtl2", ["TLB", "Page Walker"]],
]);
console.log("✓ projects, IPs, modules");

const days = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const tickets = [
  [usb, "USB Protocol Layer", "Packet Assembler", "False EOP flag asserted for valid USB packet", "CRITICAL", "P0", "PROTOCOL", "dv1", "rtl1", days(2), "usb_pkt_long_payload_test", "a_eop_valid"],
  [usb, "USB Protocol Layer", "RX Controller", "RX payload signals remain unknown (X) after reset", "HIGH", "P1", "RESET", "dv1", "rtl1", days(5), "usb_rx_reset_seq_test", null],
  [usb, "USB Protocol Layer", "Bus Turnaround", "Bus turnaround counter timing mismatch vs spec 7.1.18", "HIGH", "P1", "TIMING", "dv2", "rtl2", days(-2), "usb_bus_ta_timeout_test", "a_ta_window"],
  [usb, "USB Protocol Layer", "TX Controller", "CRC16 mismatch on zero-length data packet", "MEDIUM", "P2", "FUNCTIONAL", "dv2", null, days(10), "usb_tx_zlp_test", null],
  [usb, "UTMI Interface", "Line State Decoder", "SE0 glitch decoded as reset during HS chirp", "HIGH", "P1", "FUNCTIONAL", "dv1", "rtl2", days(6), "utmi_chirp_test", null],
  [soc, "AES", "Round Engine", "AES-256 decrypt output wrong for last round when key changes mid-stream", "CRITICAL", "P0", "FUNCTIONAL", "dv2", "rtl2", days(1), "aes_key_switch_test", null],
  [soc, "I2C", "Clock Stretching", "SCL held low beyond timeout not flagged as error", "MEDIUM", "P2", "ASSERTION", "dv1", "rtl1", days(12), "i2c_stretch_timeout_test", "a_scl_low_timeout"],
  [soc, "UART", "RX FIFO", "RX FIFO overflow status bit not sticky", "LOW", "P3", "RTL", "dv2", "rtl1", days(20), "uart_fifo_overflow_test", null],
  [soc, "MMU", "TLB", "Functional coverage hole: TLB eviction with dirty entry", "MEDIUM", "P2", "COVERAGE", "dv1", null, days(15), "mmu_tlb_random_test", null],
  [soc, "MMU", "Page Walker", "Formal: page walker deadlock property fails at depth 42", "HIGH", "P1", "FORMAL", "dv2", "rtl2", days(4), "fv_pw_deadlock", "p_no_deadlock"],
];

const created = [];
for (const [proj, ip, mod, title, severity, priority, bug_type, rep, asg, due, test_case, assertion_id] of tickets) {
  const [t] = await must(
    db.from("tickets").insert({
      title, project_id: proj.id, ip_id: proj.ips[ip].id, module_id: proj.ips[ip].mods[mod],
      reporter_id: ids[rep], assignee_id: asg ? ids[asg] : null, severity, priority, bug_type,
      category: "DESIGN", rtl_revision: "rtl_r1.4.2", due_date: due, test_case, assertion_id,
      test_seed: String(Math.floor(Math.random() * 1e9)), sim_environment: "UVM 1.2, SV testbench",
      eda_tool: "Synopsys VCS W-2024.09 / Verdi", regression_status: "failing",
      description: `${title}.\n\nObserved in nightly regression on ${mod}.`,
      steps_to_reproduce: `1. make sim TEST=${test_case} SEED=<seed>\n2. Open waveform at the failing timestamp\n3. Check ${mod} outputs`,
      expected_result: "Behaviour per micro-architecture spec.", actual_result: "Mismatch reported by scoreboard / assertion.",
    }).select()
  );
  created.push(t);
}
console.log("✓ tickets");

// Move a few tickets through the lifecycle using the same RPCs the app uses.
async function as(key) {
  const c = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  await must(c.auth.signInWithPassword({ email: people.find((p) => p.key === key).email, password }));
  return c;
}
const rtl1 = await as("rtl1");
const rtl2 = await as("rtl2");
const dv2 = await as("dv2");
await must(rtl1.rpc("change_ticket_status", { p_ticket_id: created[0].id, p_to: "IN_PROGRESS" }));
await must(rtl1.from("ticket_comments").insert({ ticket_id: created[0].id, author_id: ids.rtl1, kind: "debug_update",
  body: "Root-causing: EOP detect uses registered SE0 which is one cycle late when payload ends on a byte boundary. @arjun.dv can you share the seed?" }));
await must(rtl2.rpc("change_ticket_status", { p_ticket_id: created[2].id, p_to: "IN_PROGRESS" }));
await must(rtl2.rpc("change_ticket_status", { p_ticket_id: created[2].id, p_to: "FIXED", p_comment: "Counter now resets on SE0→J transition. Fixed in rtl_r1.4.3.", p_fixed_in_revision: "rtl_r1.4.3" }));
await must(rtl1.rpc("change_ticket_status", { p_ticket_id: created[7].id, p_to: "IN_PROGRESS" }));
await must(rtl1.rpc("change_ticket_status", { p_ticket_id: created[7].id, p_to: "FIXED", p_comment: "Overflow bit is now sticky until W1C.", p_fixed_in_revision: "rtl_r1.4.3" }));
await must(dv2.rpc("change_ticket_status", { p_ticket_id: created[7].id, p_to: "VERIFIED", p_comment: "uart_fifo_overflow_test passes on 50 seeds." }));
await must(dv2.rpc("change_ticket_status", { p_ticket_id: created[7].id, p_to: "CLOSED" }));
await must(rtl2.rpc("change_ticket_status", { p_ticket_id: created[5].id, p_to: "IN_PROGRESS" }));
await must(rtl2.rpc("change_ticket_status", { p_ticket_id: created[5].id, p_to: "FIXED", p_comment: "Key register now double-buffered.", p_fixed_in_revision: "rtl_r1.4.3" }));
await must(dv2.rpc("change_ticket_status", { p_ticket_id: created[5].id, p_to: "REOPENED", p_comment: "Still fails with seed 8812, see new waveform." }));
console.log("✓ lifecycle examples");
console.log(`\nDemo logins (password: ${password}):`);
for (const p of people) console.log(`  ${p.role.padEnd(13)} ${p.email}`);
