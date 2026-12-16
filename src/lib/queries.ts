import type { TicketStatus } from "@/lib/constants";

export const TICKET_LIST_SELECT =
  "id,key,title,status,severity,priority,bug_type,created_at,updated_at,due_date,reopen_count," +
  "project:projects(id,code,name),ip:ips(id,name),module:modules(id,name)," +
  "reporter:profiles!tickets_reporter_id_fkey(id,full_name),assignee:profiles!tickets_assignee_id_fkey(id,full_name)";

export type TicketRow = {
  id: string;
  key: string;
  title: string;
  status: TicketStatus;
  severity: string;
  priority: string;
  bug_type: string;
  created_at: string;
  updated_at: string;
  due_date: string | null;
  reopen_count: number;
  project: { id: string; code: string; name: string } | null;
  ip: { id: string; name: string } | null;
  module: { id: string; name: string } | null;
  reporter: { id: string; full_name: string } | null;
  assignee: { id: string; full_name: string } | null;
};
