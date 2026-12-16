import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Lookups = {
  projects: { id: string; code: string; name: string; status: string; lead_id: string | null }[];
  ips: { id: string; name: string; project_id: string }[];
  modules: { id: string; name: string; ip_id: string }[];
  people: { id: string; full_name: string; role: string; handle: string; active: boolean; team: string | null }[];
  severities: { code: string; label: string; rank: number; active: boolean }[];
  priorities: { code: string; label: string; rank: number; active: boolean }[];
  bugTypes: { code: string; label: string; active: boolean }[];
  categories: { code: string; label: string; active: boolean }[];
};

export const getLookups = cache(async (): Promise<Lookups> => {
  const s = await createClient();
  const [projects, ips, modules, people, severities, priorities, bugTypes, categories] = await Promise.all([
    s.from("projects").select("id,code,name,status,lead_id").order("code"),
    s.from("ips").select("id,name,project_id").order("name"),
    s.from("modules").select("id,name,ip_id").order("name"),
    s.from("profiles").select("id,full_name,role,handle,active,team").order("full_name"),
    s.from("severity_levels").select("*").order("rank"),
    s.from("priority_levels").select("*").order("rank"),
    s.from("bug_types").select("*").order("sort_order"),
    s.from("bug_categories").select("*").order("sort_order"),
  ]);
  return {
    projects: projects.data ?? [], ips: ips.data ?? [], modules: modules.data ?? [], people: people.data ?? [],
    severities: severities.data ?? [], priorities: priorities.data ?? [], bugTypes: bugTypes.data ?? [], categories: categories.data ?? [],
  };
});
