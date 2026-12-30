import type { Metadata } from "next";
import Link from "next/link";
import { loadProductAnalytics } from "@/lib/product-analytics";
import { AnalyticsDashboard } from "./analytics-dashboard";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { readAllRevenueRows } from "@/lib/revenue/pagination";
import { AnalyticsLastSeenTracker } from "./last-seen-tracker";
import Studio from "./studio";
export const metadata: Metadata = { title: "통계" };
export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ archive?: string }>;
}) {
  await requireAdmin();
  if ((await searchParams).archive === "1")
    return (
      <>
        <Link href="/admin/analytics">← 통계로 돌아가기</Link>
        <AnalyticsDashboard data={await loadProductAnalytics(14)} />
      </>
    );
  const db = await createClient();
  const { data, error } = await db
    .from("settings")
    .select("analytics_reset_at")
    .eq("id", 1)
    .single();
  if (error || !data) throw new Error("통계 설정 조회 실패");
  const start = data.analytics_reset_at || "1970-01-01T00:00:00Z";
  const [events, products, orders] = await Promise.all([
    readAllRevenueRows((a, b) =>
      db
        .from("booking_events")
        .select("*", a ? {} : { count: "exact" })
        .gte("occurred_at", start)
        .order("occurred_at")
        .order("id")
        .range(a, b),
    ),
    readAllRevenueRows((a, b) =>
      db
        .from("products")
        .select("id,name", a ? {} : { count: "exact" })
        .order("id")
        .range(a, b),
    ),
    readAllRevenueRows((a, b) =>
      db
        .from("reservations")
        .select("id,product_id,created_at,ref", a ? {} : { count: "exact" })
        .eq("booking_origin", "customer")
        .gte("created_at", start)
        .order("id")
        .range(a, b),
    ),
  ]);
  return (
    <>
      <AnalyticsLastSeenTracker />
      <Studio
        events={events.map((e) => ({ ...e, memo: null }))}
        products={products}
        orders={orders}
        now={new Date().toISOString()}
      />
    </>
  );
}
