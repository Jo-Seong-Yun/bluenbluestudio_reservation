import type { BookingEventRow as E } from "@/lib/supabase/database.types";
export const stages = [
  "detail_view",
  "times_view",
  "form_view",
  "review_view",
  "completed",
];
export const day = (at: string) =>
  new Date(Date.parse(at) + 32400000).toISOString().slice(0, 10);
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export function group<T>(rows: T[], key: (e: T) => string) {
  const m = new Map<string, T[]>();
  for (const e of rows) {
    const k = key(e);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(e);
  }
  return m;
}
export const sessions = (rows: E[]) => group(rows, (e) => e.session_id);
export const attempts = (rows: E[]) =>
  group(
    rows.filter((e) => e.attempt_id),
    (e) => JSON.stringify([e.session_id, e.product_id, e.attempt_id]),
  );
export const views = (rows: E[]) =>
  rows.filter((e) => e.event_kind === "detail_view");
export const completed = (rows: E[]) =>
  rows.filter((e) => e.event_kind === "completed" && e.reservation_id);
export const unique = (rows: E[]) =>
  new Set(completed(rows).map((e) => e.reservation_id)).size;
export const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "—";
export function rate(rows: E[], product = false) {
  const base = sessions(product ? views(rows) : rows);
  return pct(
    [...sessions(completed(rows)).keys()].filter((k) => base.has(k)).length,
    base.size,
  );
}
export function progress(rows: E[], now: number, minutes: number) {
  const reached: E[] = [];
  for (const e of rows)
    if (e.event_kind === stages[reached.length]) reached.push(e);
  const done = rows.some((e) => e.event_kind === "completed");
  const idle =
    now - Date.parse(rows[rows.length - 1].occurred_at) >= minutes * 60000;
  return { rows, reached, done, closed: done || idle };
}
export function dwell(values: number[]) {
  if (!values.length) return "—";
  const v = values.slice().sort((a, b) => a - b),
    n = v.length;
  return (
    Math.round(v.reduce((a, b) => a + b, 0) / n) +
    "초 / " +
    Math.round((v[Math.floor(n / 2)] + v[Math.floor((n - 1) / 2)]) / 2) +
    "초"
  );
}
