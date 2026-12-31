import { DEFAULT_INQUIRY_URL } from "@/lib/booking/inquiry";
import { depositEnabled } from "@/lib/booking/deposit";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { GoogleSheetsBackfillSection } from "./google-sheets-backfill-section";
import { GoogleCalendarBackfillSection } from "./google-calendar-backfill-section";
import { RecordSheetTemplateSection } from "./record-sheet-template-section";
import { getRecordSheetTemplateRows } from "@/lib/record-sheet/template-store";
import { getPricedOptionLabels } from "@/app/admin/actions";

import { AccountSettings } from "./account-settings";
import { requireAdmin } from "@/lib/supabase/auth";
import { createClient as createVerifier } from "@supabase/supabase-js";
import { supabaseUrl, supabasePublishableKey } from "@/lib/supabase/env";
import { siteBaseUrl } from "@/lib/site";
import { z } from "zod";

async function changeAccount(_previous: unknown, form: FormData) {
  "use server";
  const id = await requireAdmin();
  const mode = form.get("mode");
  const current = form.get("current");
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = form.get("next");
  if (
    typeof current !== "string" ||
    !current ||
    !["password", "email"].includes(String(mode))
  )
    return { error: "변경 항목과 현재 비밀번호를 확인해 주세요." };
  if (mode === "email") {
    if (email.length > 254 || !z.email().safeParse(email).success)
      return { error: "올바른 이메일 주소를 입력해 주세요." };
  } else if (
    mode !== "password" ||
    typeof password !== "string" ||
    password.length < 8 ||
    password === current ||
    password !== form.get("repeat")
  ) {
    return {
      error:
        "현재와 다른 8자 이상의 새 비밀번호를 두 칸에 동일하게 입력해 주세요.",
    };
  }
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user?.email || user.id !== id)
    return { error: "로그인이 만료되었습니다. 다시 로그인해 주세요." };
  if (mode === "email" && user.email.toLowerCase() === email)
    return { error: "현재 아이디와 다른 이메일을 입력해 주세요." };
  const verifier = createVerifier(supabaseUrl(), supabasePublishableKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await verifier.auth.signInWithPassword({
    email: user.email,
    password: current,
  });
  if (error || data.user?.id !== id)
    return {
      error:
        error?.status === 429
          ? "요청이 많습니다. 잠시 후 다시 시도해 주세요."
          : "현재 비밀번호 확인에 실패했습니다.",
    };
  try {
    const result =
      mode === "email"
        ? await db.auth.updateUser(
            { email },
            {
              emailRedirectTo: siteBaseUrl()
                ? siteBaseUrl() + "/admin/settings"
                : undefined,
            },
          )
        : await verifier.auth.updateUser({ password: String(password) });
    if (result.error) {
      const code = result.error.code;
      return {
        error:
          result.error.status === 429
            ? "요청이 많습니다. 잠시 후 다시 시도해 주세요."
            : code === "email_exists"
              ? "이미 사용 중인 이메일입니다."
              : code === "weak_password"
                ? "더 강한 비밀번호를 입력해 주세요."
                : mode === "email"
                  ? "이메일 변경을 요청하지 못했습니다. 주소와 인증 메일 발송 설정을 확인해 주세요."
                  : "비밀번호를 변경하지 못했습니다. 다시 로그인 후 시도해 주세요.",
      };
    }
    if (mode === "email")
      return {
        message:
          result.data.user?.email?.toLowerCase() === email
            ? "로그인 이메일이 변경되었습니다."
            : "인증 메일을 요청했습니다. 기존 주소와 새 주소의 받은편지함 및 스팸함을 확인해 주세요.",
      };
    await db.auth.signOut({ scope: "local" });
    return { login: true, message: "비밀번호가 변경되었습니다." };
  } finally {
    await verifier.auth.signOut({ scope: "local" });
  }
}

import { SettingsWorkspace } from "./settings-workspace";
import { revalidatePath } from "next/cache";
import { inquiryUrl } from "@/lib/booking/inquiry";
import type { Database } from "@/lib/supabase/database.types";
async function saveSection(
  index: number,
  form: FormData,
): Promise<{ error?: string }> {
  "use server";
  await requireAdmin();
  const db = await createClient();
  const str = (name: string) => String(form.get(name) ?? "").trim();
  const patch: Database["public"]["Tables"]["settings"]["Update"] = {};
  const invalid = { error: "입력값을 확인해 주세요." };
  if (index === 0) {
    const n = (name: string) => (str(name) ? Number(str(name)) : NaN);
    const slot = n("slotIntervalMin"),
      min = n("minLeadDays"),
      max = n("maxAdvanceDays"),
      cancel = n("cancelDeadlineHours");
    if (
      ![slot, min, max, cancel].every(Number.isSafeInteger) ||
      slot < 5 ||
      slot % 5 ||
      min < 0 ||
      max < 1 ||
      cancel < 0
    )
      return invalid;
    if (min > max)
      return { error: "예약 시작일은 최대 예약 가능 기간을 넘을 수 없습니다." };
    Object.assign(patch, {
      slot_interval_min: slot,
      min_lead_days: min,
      max_advance_days: max,
      cancel_deadline_hours: cancel,
    });
  } else if (index === 1) {
    if (!form.has("studioIntro") || !form.has("inquiryUrl")) return invalid;
    patch.studio_intro = str("studioIntro") || null;
    patch.show_product_thumbnails = str("showProductThumbnails") === "on";
  } else if (index === 2) {
    if (
      !["true", "false"].includes(str("depositEnabled")) ||
      !str("reservationSuccessHeading") ||
      !str("reservationSuccessMessage") ||
      !form.has("notice")
    )
      return invalid;
    if (str("depositEnabled") === "true") {
      if (!form.has("bankAccount")) return invalid;
      patch.bank_account = str("bankAccount") || null;
    }
    patch.notice = str("notice") || null;
    patch.reservation_success_heading = str("reservationSuccessHeading");
    patch.reservation_success_message = str("reservationSuccessMessage");
    const check = await db
      .from("reservations")
      .select("deposit_required")
      .limit(0);
    if (check.error)
      return { error: "예약별 예약금 설정을 확인하지 못했습니다." };
  } else if (index === 3) {
    if (
      !["adminNotifyPhone", "adminNotifyEmail", "logoUrl", "brandColor"].every(
        (k) => form.has(k),
      )
    )
      return invalid;
    const phone = str("adminNotifyPhone").replace(/[- ]/g, ""),
      email = str("adminNotifyEmail"),
      logo = str("logoUrl"),
      color = str("brandColor");
    if (phone && !/^01[0-9]{8,9}$/.test(phone))
      return { error: "알림 전화번호를 확인해 주세요." };
    if (email && !z.email().safeParse(email).success)
      return { error: "알림 이메일을 확인해 주세요." };
    if (logo && !/^https?:\/\//.test(logo)) return invalid;
    if (color && !/^#[a-fA-F0-9]{6}$/.test(color))
      return { error: "브랜드 색상은 #과 6자리 색상 코드로 입력해 주세요." };
    Object.assign(patch, {
      admin_notify_phone: phone || null,
      admin_notify_email: email || null,
      logo_url: logo || null,
      brand_color: color || null,
    });
  } else return invalid;
  if (index === 1 || index === 2) {
    const url = inquiryUrl(str("inquiryUrl"));
    if (index === 1 && str("inquiryUrl") && !url)
      return { error: "문의 링크는 https://로 시작해야 합니다." };
    const { data } = await db
      .from("settings")
      .select("booking_style")
      .eq("id", 1)
      .single();
    if (!data?.booking_style)
      return { error: "예약 화면 설정을 불러오지 못했습니다." };
    patch.booking_style = {
      ...data.booking_style,
      ...(index === 1
        ? { inquiryUrl: url ?? "" }
        : { depositEnabled: str("depositEnabled") === "true" }),
    };
    const result = await db
      .from("settings")
      .update(patch)
      .eq("id", 1)
      .filter("booking_style", "eq", JSON.stringify(data.booking_style))
      .select("id");
    if (result.error) return { error: "설정을 저장하지 못했습니다." };
    if (!result.data?.length)
      return { error: "다른 설정이 변경되었습니다. 다시 저장해 주세요." };
  } else {
    const result = await db
      .from("settings")
      .update(patch)
      .eq("id", 1)
      .select("id")
      .single();
    if (result.error) return { error: "설정을 저장하지 못했습니다." };
  }
  revalidatePath("/admin/settings");
  revalidatePath("/booking", "layout");
  revalidatePath("/");
  return {};
}

export const metadata: Metadata = { title: "설정" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: settings }, recordSheetRows, pricedOptionLabels, account] =
    await Promise.all([
      supabase
        .from("settings")
        .select(
          "booking_style, slot_interval_min, min_lead_days, max_advance_days, cancel_deadline_hours, bank_account, studio_intro, notice, reservation_success_heading, reservation_success_message, admin_notify_phone, admin_notify_email, show_product_thumbnails, logo_url, brand_color",
        )
        .eq("id", 1)
        .single(),
      getRecordSheetTemplateRows(),
      getPricedOptionLabels(),
      supabase.auth.getUser(),
    ]);

  if (!settings) {
    return (
      <p className="text-muted text-sm">
        설정 행을 찾을 수 없습니다. 마이그레이션이 제대로 적용되었는지 확인해
        주시기 바랍니다.
      </p>
    );
  }

  return (
    <SettingsWorkspace
      save={saveSection}
      account={
        account.data.user?.email ? (
          <AccountSettings
            email={account.data.user.email}
            pendingEmail={account.data.user.new_email}
            change={changeAccount}
          />
        ) : (
          <p>로그인 정보를 확인해 주세요.</p>
        )
      }
      tools={
        <div className="space-y-6">
          <div className="min-w-0">
            <RecordSheetTemplateSection
              initialRows={recordSheetRows}
              optionLabels={pricedOptionLabels}
            />
          </div>
          <details className="border-y border-border py-5">
            <summary className="cursor-pointer font-medium">
              구글 시트·캘린더 연동
            </summary>
            <p className="mt-1 text-sm text-muted">
              누락된 예약이 있을 때 필요한 서비스만 실행하세요.
            </p>
            <GoogleSheetsBackfillSection />
            <GoogleCalendarBackfillSection />
          </details>
        </div>
      }
      initial={{
        inquiryUrl: settings.booking_style?.inquiryUrl ?? DEFAULT_INQUIRY_URL,
        slotIntervalMin: settings.slot_interval_min,
        minLeadDays: settings.min_lead_days,
        maxAdvanceDays: settings.max_advance_days,
        cancelDeadlineHours: settings.cancel_deadline_hours,
        bankAccount: settings.bank_account ?? "",
        depositRequired: depositEnabled(settings.booking_style),
        studioIntro: settings.studio_intro ?? "",
        notice: settings.notice ?? "",
        reservationSuccessHeading: settings.reservation_success_heading,
        reservationSuccessMessage: settings.reservation_success_message,
        adminNotifyPhone: settings.admin_notify_phone ?? "",
        adminNotifyEmail: settings.admin_notify_email ?? "",
        showProductThumbnails: settings.show_product_thumbnails,
        logoUrl: settings.logo_url ?? "",
        brandColor: settings.brand_color ?? "",
      }}
    />
  );
}
