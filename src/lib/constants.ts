export type AppRole = "admin" | "lead" | "dv_engineer" | "rtl_engineer" | "pd_engineer";
export type TicketStatus =
  | "NEW" | "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "FIXED" | "VERIFIED" | "CLOSED"
  | "REOPENED" | "REJECTED" | "DUPLICATE" | "ON_HOLD" | "NEEDS_INFO";

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  lead: "Project Manager / Lead",
  dv_engineer: "DV Engineer",
  rtl_engineer: "RTL Design Engineer",
  pd_engineer: "Physical Design Engineer",
};
export const ROLE_SHORT: Record<AppRole, string> = {
  admin: "Admin", lead: "Lead", dv_engineer: "DV", rtl_engineer: "RTL", pd_engineer: "PD",
};
export const ROLES = Object.keys(ROLE_LABELS) as AppRole[];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  NEW: "New",
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  FIXED: "Fixed – Ready for Verification",
  VERIFIED: "Verified",
  CLOSED: "Closed",
  REOPENED: "Reopened",
  REJECTED: "Rejected",
  DUPLICATE: "Duplicate",
  ON_HOLD: "On Hold",
  NEEDS_INFO: "Needs More Information",
};
export const STATUS_SHORT: Record<TicketStatus, string> = { ...STATUS_LABELS, FIXED: "Ready for Verification", NEEDS_INFO: "Needs Info" };

export const STATUS_STYLES: Record<TicketStatus, string> = {
  NEW: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300",
  OPEN: "bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300",
  ASSIGNED: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-300",
  IN_PROGRESS: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300",
  FIXED: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300",
  VERIFIED: "bg-teal-50 text-teal-700 ring-teal-600/20 dark:bg-teal-500/10 dark:text-teal-300",
  CLOSED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300",
  REOPENED: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300",
  REJECTED: "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300",
  DUPLICATE: "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300",
  ON_HOLD: "bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-500/10 dark:text-zinc-300",
  NEEDS_INFO: "bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/10 dark:text-orange-300",
};
export const STATUSES = Object.keys(STATUS_LABELS) as TicketStatus[];
export const TERMINAL: TicketStatus[] = ["CLOSED", "REJECTED", "DUPLICATE"];
export const ACTIVE_STATUSES = STATUSES.filter((s) => !TERMINAL.includes(s));

export const ATTACHMENT_KINDS = {
  waveform: "Waveform screenshot",
  sim_log: "Simulation log",
  error_log: "Error log",
  rtl_snippet: "RTL snippet",
  tb_snippet: "Testbench snippet",
  assertion_report: "Assertion failure report",
  coverage_report: "Coverage report",
  rtl_fix: "Modified RTL / fix",
  other: "Other",
} as const;
export type AttachmentKind = keyof typeof ATTACHMENT_KINDS;

export const COMMENT_KINDS = {
  comment: "Comment",
  debug_update: "Debug update",
  rtl_change: "RTL change",
  verification: "Verification result",
  question: "Question",
} as const;

export const REGRESSION_STATUS = {
  not_run: "Not run",
  running: "Running",
  passing: "Passing",
  failing: "Failing",
  partial: "Partially passing",
} as const;

export const NOTIFICATION_TYPES: Record<string, string> = {
  assigned: "A bug is assigned to me",
  new_ticket: "A bug is raised in my project / IP",
  comment: "Someone comments on my ticket",
  mention: "Someone @mentions me",
  status: "Ticket status changes",
  reopened: "A bug I own is reopened",
  ready_for_verification: "A bug I reported is ready for verification",
  overdue: "A ticket is overdue",
  closed: "A ticket is closed",
};

export const PAGE_SIZE = 25;
