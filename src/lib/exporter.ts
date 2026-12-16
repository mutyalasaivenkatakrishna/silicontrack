import "server-only";
import ExcelJS from "exceljs";

export type Sheet = { name: string; columns: { header: string; key: string; width?: number }[]; rows: Record<string, unknown>[] };

function csvCell(v: unknown) {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // CSV/formula injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(sheets: Sheet[]) {
  return "﻿" + sheets.map((sh) => {
    const head = sheets.length > 1 ? `# ${sh.name}\n` : "";
    return head + [sh.columns.map((c) => csvCell(c.header)).join(","), ...sh.rows.map((r) => sh.columns.map((c) => csvCell(r[c.key])).join(","))].join("\n");
  }).join("\n\n");
}

export async function toXlsx(sheets: Sheet[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SiliconTrack · KYROS Semi";
  wb.created = new Date();
  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.name.slice(0, 31));
    ws.columns = sh.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18 }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1B33" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    sh.rows.forEach((r) => ws.addRow(Object.fromEntries(sh.columns.map((c) => {
      const v = r[c.key];
      return [c.key, typeof v === "string" && /^[=+\-@]/.test(v) ? "'" + v : v];
    }))));
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sh.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function fileResponse(body: string | Buffer, name: string, format: "csv" | "xlsx") {
  return new Response(new Uint8Array(typeof body === "string" ? Buffer.from(body, "utf8") : body), {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
