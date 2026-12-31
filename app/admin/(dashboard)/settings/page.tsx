import { DEFAULT_INQUIRY_URL } from "@/lib/booking/inquiry";
import { InquirySettings } from "./inquiry-settings";
import { DepositToggle } from "./deposit-toggle";
import { depositEnabled } from "@/lib/booking/deposit";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./settings-form";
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
    password.length < 12 ||
    password === current ||
    password !== form.get("repeat")
  ) {
    return {
      error:
        "현재와 다른 12자 이상의 새 비밀번호를 두 칸에 동일하게 입력해 주세요.",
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

export const metadata: Metadata = { title: "예약 설정" };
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
    <div>
      {account.data.user?.email && (
        <AccountSettings
          email={account.data.user.email}
          pendingEmail={account.data.user.new_email}
          change={changeAccount}
        />
      )}
      <InquirySettings
        initial={settings.booking_style?.inquiryUrl ?? DEFAULT_INQUIRY_URL}
      />
      <DepositToggle initial={depositEnabled(settings.booking_style)} />
      <SettingsForm
        initial={{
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

      <div className="mt-10 max-w-xl">
        <RecordSheetTemplateSection
          initialRows={recordSheetRows}
          optionLabels={pricedOptionLabels}
        />
      </div>

      <div className="mt-10 max-w-xl">
        <GoogleSheetsBackfillSection />
        <GoogleCalendarBackfillSection />
      </div>
    </div>
  );
}
