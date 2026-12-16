export type Report = {
  total: number; open: number; closed: number; reopened_pct: number; overdue: number;
  avg_resolution_h: number | null; avg_verification_h: number | null;
  per_engineer: { name: string; role: string; raised: number; assigned_open: number; fixed: number; closed: number }[];
  by_severity: { name: string; code: string; value: number }[];
  by_project: { name: string; value: number }[];
  by_ip: { name: string; value: number }[];
  by_type: { name: string; value: number }[];
  monthly: { month: string; raised: number; closed: number }[];
  aging: { name: string; value: number }[];
};

export const hours = (h: number | null) => (h == null ? "—" : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`);
