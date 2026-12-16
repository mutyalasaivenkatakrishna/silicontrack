"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const axis = { stroke: "var(--chart-text)", fontSize: 11, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="0" vertical={false} />;
const tooltipStyle = {
  contentStyle: { background: "var(--tt-bg, #0b1b33)", border: "none", borderRadius: 6, color: "#fff", fontSize: 12, padding: "6px 10px" },
  itemStyle: { color: "#fff" },
  labelStyle: { color: "#cbd5e1", marginBottom: 2 },
  cursor: { fill: "rgba(100,116,139,0.08)" },
};

type Datum = { name: string; value: number; color?: string };

/** Horizontal bar list – one series, sorted, with value labels. */
export function HBar({ data, color = "var(--series-1)", height }: { data: Datum[]; color?: string; height?: number }) {
  if (!data.length) return <p className="muted py-10 text-center text-sm">No data yet</p>;
  const h = height ?? Math.max(120, data.length * 30 + 20);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 32, top: 4, bottom: 4 }} barCategoryGap={6}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={130} {...axis} tick={{ fill: "var(--chart-text)", fontSize: 11 }} />
        <Tooltip {...tooltipStyle} formatter={(v) => [v, "Bugs"]} />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={18} label={{ position: "right", fill: "var(--chart-text)", fontSize: 11 }}>
          {data.map((d, i) => <Cell key={i} fill={d.color ?? color} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Vertical bars, one series. */
export function VBar({ data, height = 220 }: { data: Datum[]; height?: number }) {
  if (!data.length) return <p className="muted py-10 text-center text-sm">No data yet</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: -16, right: 8, top: 16, bottom: 0 }}>
        {grid}
        <XAxis dataKey="name" {...axis} interval={0} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip {...tooltipStyle} formatter={(v) => [v, "Bugs"]} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36} label={{ position: "top", fill: "var(--chart-text)", fontSize: 11 }}>
          {data.map((d, i) => <Cell key={i} fill={d.color ?? "var(--series-1)"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Two-series grouped bars (e.g. open vs closed per project). */
export function GroupedBar({ data, a, b, height = 220 }: {
  data: Record<string, string | number>[]; a: { key: string; label: string }; b: { key: string; label: string }; height?: number;
}) {
  if (!data.length) return <p className="muted py-10 text-center text-sm">No data yet</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: -16, right: 8, top: 8, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="name" {...axis} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip {...tooltipStyle} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--chart-text)" }} />
        <Bar dataKey={a.key} name={a.label} fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey={b.key} name={b.label} fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Raised vs closed over time – two lines, one axis. */
export function TrendLines({ data, x, height = 240 }: { data: Record<string, string | number>[]; x: string; height?: number }) {
  if (!data.length) return <p className="muted py-10 text-center text-sm">No data yet</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: -16, right: 12, top: 8, bottom: 0 }}>
        {grid}
        <XAxis dataKey={x} {...axis} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--chart-text)", strokeDasharray: "3 3" }} />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--chart-text)" }} />
        <Line type="monotone" dataKey="raised" name="Raised" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        <Line type="monotone" dataKey="closed" name="Closed" stroke="var(--series-3)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
