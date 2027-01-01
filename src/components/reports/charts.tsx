"use client";

import Link from "next/link";
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Bucket, MonthPoint } from "@/lib/domain/analytics";
import { REQUEST_SOURCES } from "@/lib/domain/constants";

const tooltipStyle = {
  background: "var(--bg)",
  border: "1px solid var(--line)",
  borderRadius: 6,
  boxShadow: "0 4px 16px rgb(0 0 0 / 0.08)",
  color: "var(--fg)",
  fontSize: 12,
  padding: "6px 10px",
};
const tick = { fill: "var(--fg-muted)", fontSize: 11 };

const Key = ({ color, children }: { color: string; children: string }) => (
  <span className="flex items-center gap-1.5">
    <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: color }} />
    {children}
  </span>
);

/** Requested against completed, per month, on one shared axis. */
export function MonthlyChart({ points, height = 200 }: { points: MonthPoint[]; height?: number }) {
  return (
    <figure className="relative">
      <figcaption className="mb-2 flex gap-4 text-xs text-muted">
        <Key color="var(--chart-1)">Requested</Key>
        <Key color="var(--chart-3)">Completed</Key>
      </figcaption>
      <div aria-hidden style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: "var(--line-strong)" }} minTickGap={16} />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={28} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "var(--fg)", padding: 0 }} cursor={{ stroke: "var(--line-strong)" }} />
            <Line
              name="Requested"
              dataKey="created"
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: "var(--bg)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              name="Completed"
              dataKey="completed"
              stroke="var(--chart-3)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: "var(--bg)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
        <caption>Requests per month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Requested</th>
            <th>Completed</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.month}>
              <th>{p.label}</th>
              <td>{p.created}</td>
              <td>{p.completed}</td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </figure>
  );
}

/** A source keeps its colour whatever the filter or ranking. */
const sourceColor = (key: string) => `var(--chart-${REQUEST_SOURCES.findIndex((s) => s === key) + 1})`;

/** Donut with the counts listed beside it, so colour is never the only cue. */
export function SourceDonut({ buckets }: { buckets: Bucket[] }) {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  return (
    <div className="flex items-center gap-6">
      <div aria-hidden className="relative size-32 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={buckets}
              dataKey="count"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              stroke="var(--bg)"
              strokeWidth={buckets.length > 1 ? 2 : 0}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {buckets.map((b) => (
                <Cell key={b.key} fill={sourceColor(b.key)} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "var(--fg)", padding: 0 }} wrapperStyle={{ zIndex: 10 }} />
          </PieChart>
        </ResponsiveContainer>
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-center text-xs text-muted">
          <span>
            <span className="block text-base font-medium text-fg">{total}</span>
            {total === 1 ? "request" : "requests"}
          </span>
        </span>
      </div>
      <ul className="min-w-0 flex-1 space-y-1 text-sm">
        {buckets.map((b) => (
          <li key={b.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: sourceColor(b.key) }} />
            <span className="flex-1 truncate">{b.label}</span>
            <span className="tabular text-muted">{b.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ranked bars. One measure, so one colour; every value is printed. */
export function BarList({
  rows,
  format = String,
  limit = 8,
  empty = "No data for these filters.",
}: {
  rows: { key: string; label: string; value: number; hint?: string; href?: string }[];
  format?: (value: number) => string;
  limit?: number;
  empty?: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (!rows.length) return <p className="border-t pt-3 text-sm text-muted">{empty}</p>;
  return (
    <>
      <ul className="space-y-2.5 border-t pt-3 text-sm">
        {rows.slice(0, limit).map((row) => (
          <li key={row.key}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">
                {row.href ? (
                  <Link href={row.href} className="hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  row.label
                )}
                {row.hint && <span className="ml-2 text-xs text-muted">{row.hint}</span>}
              </span>
              <span className="tabular shrink-0">{format(row.value)}</span>
            </span>
            <span aria-hidden className="mt-1 block h-1.5">
              <span className="block h-full min-w-0.5 rounded-r-sm bg-(--chart-1)" style={{ width: `${(row.value / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {rows.length > limit && <p className="mt-2 text-xs text-muted">{rows.length - limit} more in the CSV export</p>}
    </>
  );
}
