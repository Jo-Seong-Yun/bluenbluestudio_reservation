"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  House,
  Wallet,
  Mail,
  FolderSync,
  UserRound,
} from "lucide-react";
import { Button, ErrorText, Field, inputClass } from "@/components/ui";
import { useReportPending } from "@/components/pending-overlay";
import { ReservationSuccessPreview } from "./reservation-success-preview";
import { uploadLogoImage } from "@/lib/storage-upload";

export type SettingsFormValues = {
  slotIntervalMin: number;
  minLeadDays: number;
  maxAdvanceDays: number;
  cancelDeadlineHours: number;
  bankAccount: string;
  depositRequired: boolean;
  inquiryUrl: string;
  studioIntro: string;
  notice: string;
  reservationSuccessHeading: string;
  reservationSuccessMessage: string;
  adminNotifyPhone: string;
  adminNotifyEmail: string;
  showProductThumbnails: boolean;
  logoUrl: string;
  brandColor: string;
};
const sections = [
  ["예약 규칙", "예약 가능 기간과 취소 기한을 정합니다.", CalendarDays],
  ["고객 화면", "첫 화면과 상품 목록, 문의 버튼을 관리합니다.", House],
  [
    "예약금·완료",
    "예약 확정 방식과 신청 직후의 안내를 함께 설정합니다.",
    Wallet,
  ],
  ["알림·이메일", "관리자 수신처와 발송 메일의 디자인을 관리합니다.", Mail],
  [
    "기록·연동",
    "촬영 기록표와 외부 서비스 반영 작업을 관리합니다.",
    FolderSync,
  ],
  ["관리자 계정", "로그인 이메일과 비밀번호를 변경합니다.", UserRound],
] as const;
type Props = {
  initial: SettingsFormValues;
  account: ReactNode;
  tools: ReactNode;
  save: (index: number, form: FormData) => Promise<{ error?: string }>;
};
export function SettingsWorkspace({ initial, account, tools, save }: Props) {
  const [active, A] = useState(0),
    [dirty, D] = useState<number[]>([]),
    [pending, P] = useState(false),
    [message, M] = useState(""),
    [error, E] = useState("");
  const [deposit, setDeposit] = useState(initial.depositRequired),
    [color, setColor] = useState(initial.brandColor);
  useReportPending(pending);
  function mark(i: number) {
    D((old) => (old.includes(i) ? old : [...old, i]));
    M("");
    E("");
  }
  useEffect(() => {
    if (!dirty.length) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [reservationSuccessHeading, setReservationSuccessHeading] = useState(
    initial.reservationSuccessHeading,
  );
  const [reservationSuccessMessage, setReservationSuccessMessage] = useState(
    initial.reservationSuccessMessage,
  );
  const [bankAccount, setBankAccount] = useState(initial.bankAccount);
  const [notice, setNotice] = useState(initial.notice);
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  function panel(i: number, body: ReactNode) {
    return (
      <div hidden={i !== active}>
        <form
          className="space-y-5"
          onChange={() => mark(i)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending || logoUploading || active !== i) return;
            const data = new FormData(e.currentTarget);
            P(true);
            E("");
            M("");
            try {
              const r = await save(i, data);
              if (r.error) E(r.error);
              else {
                D((old) => old.filter((k) => k !== i));
                M(sections[i][0] + " 설정을 저장했습니다.");
              }
            } catch {
              E("저장 결과를 확인하지 못했습니다. 연결을 확인해 주세요.");
            } finally {
              P(false);
            }
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-6">
            {body}
          </fieldset>
          <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div role="status" className="text-sm text-muted">
              {error ? (
                <ErrorText>{error}</ErrorText>
              ) : (
                message || (dirty.includes(i) ? "저장하지 않은 변경사항" : "")
              )}
            </div>
            <Button
              type="submit"
              disabled={pending || logoUploading || !dirty.includes(i)}
            >
              {pending ? "저장 중…" : "변경사항 저장"}
            </Button>
          </div>
        </form>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl pb-12">
      <header className="mb-6 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">설정</h1>
        {dirty.length > 0 && (
          <span className="text-sm text-amber-700">
            저장 전 · {dirty.length}개 메뉴
          </span>
        )}
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="설정 메뉴"
          className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-subtle p-1.5 lg:sticky lg:top-20 lg:grid-cols-1"
        >
          {sections.map(([title, , Icon], i) => (
            <button
              type="button"
              key={title}
              aria-pressed={i === active}
              disabled={pending || logoUploading}
              onClick={() => {
                A(i);
                M("");
                E("");
              }}
              className={
                "relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-3 text-xs font-semibold sm:text-sm lg:flex-row lg:justify-start lg:gap-3 lg:px-4 " +
                (active === i
                  ? "bg-brand text-white shadow-sm"
                  : "text-muted hover:bg-surface")
              }
            >
              <Icon size={17} />
              {title}
              {dirty.includes(i) && (
                <span
                  aria-label="저장 전"
                  className="absolute right-2 top-2 size-2 rounded-full bg-amber-400"
                />
              )}
            </button>
          ))}
        </nav>
        <div className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <div className="mb-5 border-b border-border pb-5">
            <h2 className="text-xl font-bold">{sections[active][0]}</h2>
            <p className="mt-1 text-sm text-muted">{sections[active][1]}</p>
          </div>
          {panel(
            0,
            <>
              {" "}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="시간 선택 간격 (분)"
                  hint="시간 선택 화면에 몇 분 단위로 보여줄지."
                >
                  <input
                    name="slotIntervalMin"
                    type="number"
                    min={5}
                    step={5}
                    defaultValue={initial.slotIntervalMin}
                    required
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="최소 며칠 전 예약"
                  hint="1이면 당일 예약 불가, 내일부터 가능."
                >
                  <input
                    name="minLeadDays"
                    type="number"
                    min={0}
                    defaultValue={initial.minLeadDays}
                    required
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="최대 예약 가능 기간 (일)"
                  hint="예: 60이면 두 달 뒤까지 예약 가능."
                >
                  <input
                    name="maxAdvanceDays"
                    type="number"
                    min={1}
                    defaultValue={initial.maxAdvanceDays}
                    required
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="직접 취소 기한 (시간)"
                  hint="촬영 시작 이 시간 전까지만 손님이 직접 취소 가능."
                >
                  <input
                    name="cancelDeadlineHours"
                    type="number"
                    min={0}
                    defaultValue={initial.cancelDeadlineHours}
                    required
                    className={inputClass}
                  />
                </Field>
              </div>
            </>,
          )}
          {panel(
            1,
            <>
              {" "}
              <section className="space-y-4">
                <h2 className="font-bold">홈 화면 문구</h2>

                <Field
                  label="스튜디오 소개"
                  hint="랜딩 페이지에 마크다운으로 표시됩니다."
                >
                  <textarea
                    name="studioIntro"
                    rows={5}
                    defaultValue={initial.studioIntro}
                    className={inputClass}
                  />
                </Field>
              </section>
              <section className="space-y-4">
                <h2 className="font-bold">상품 목록 화면</h2>

                <label className="inline-flex cursor-pointer items-center gap-2">
                  <span className="relative inline-block h-6 w-11 shrink-0">
                    <input
                      type="checkbox"
                      name="showProductThumbnails"
                      defaultChecked={initial.showProductThumbnails}
                      className="peer sr-only"
                    />
                    <span className="bg-surface-subtle border-border peer-checked:bg-brand peer-checked:border-brand absolute inset-0 rounded-full border transition-colors" />
                    <span className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
                  </span>
                  <span className="text-sm font-medium">썸네일 표시</span>
                </label>
                <p className="text-muted -mt-3 text-xs">
                  예약하기(/booking) 상품 목록에서 각 상품 옆에 대표 이미지
                  썸네일을 보여줄지 정합니다. 꺼두면 이미지 없이
                  상품명·설명·가격만 보입니다.
                </p>
              </section>
              <Field
                label="문의하기 링크"
                hint="예약 첫 화면에 표시합니다. 비우면 문의 버튼이 숨겨집니다."
              >
                <input
                  name="inquiryUrl"
                  type="url"
                  placeholder="https://…"
                  className={inputClass}
                  defaultValue={initial.inquiryUrl}
                />
              </Field>
            </>,
          )}
          {panel(
            2,
            <>
              <div className="rounded-xl bg-surface-subtle p-4">
                <label className="flex items-center gap-3 font-semibold">
                  <input
                    type="checkbox"
                    checked={deposit}
                    onChange={(e) => setDeposit(e.target.checked)}
                    className="size-5"
                  />
                  예약금 사용
                </label>
                <input
                  type="hidden"
                  name="depositEnabled"
                  value={String(deposit)}
                />
                <p className="mt-2 text-sm text-muted">
                  {deposit
                    ? "입금 확인 후 예약이 확정됩니다."
                    : "일정 확정으로 예약이 완료되며 계좌 안내는 숨겨집니다."}{" "}
                  새 신청부터 적용됩니다.
                </p>
              </div>
              <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
                <section className="space-y-4">
                  <h2 className="font-bold">예약 완료 화면 문구</h2>
                  <p className="text-muted -mt-2 text-xs">
                    손님이 예약 신청을 제출하면 바로 이어서 보이는 화면입니다.
                  </p>

                  <Field label="완료 제목">
                    <input
                      name="reservationSuccessHeading"
                      required
                      value={reservationSuccessHeading}
                      onChange={(e) =>
                        setReservationSuccessHeading(e.target.value)
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="완료 설명">
                    <textarea
                      name="reservationSuccessMessage"
                      rows={3}
                      required
                      value={reservationSuccessMessage}
                      onChange={(e) =>
                        setReservationSuccessMessage(e.target.value)
                      }
                      className={inputClass}
                    />
                  </Field>

                  {deposit ? (
                    <Field label="입금 계좌">
                      <input
                        name="bankAccount"
                        value={bankAccount}
                        onChange={(e) => setBankAccount(e.target.value)}
                        placeholder="국민은행 000-0000-0000 (예금주)"
                        className={inputClass}
                      />
                    </Field>
                  ) : (
                    <input
                      type="hidden"
                      name="bankAccount"
                      value={bankAccount}
                    />
                  )}

                  <Field
                    label="예약 공지"
                    hint="신청 완료 화면에 함께 표시됩니다."
                  >
                    <textarea
                      name="notice"
                      rows={3}
                      value={notice}
                      onChange={(e) => setNotice(e.target.value)}
                      placeholder="촬영 전 준비사항 등을 입력해 주세요."
                      className={inputClass}
                    />
                  </Field>
                </section>
                <aside className="xl:sticky xl:top-20">
                  <ReservationSuccessPreview
                    depositRequired={deposit}
                    successHeading={reservationSuccessHeading}
                    successMessage={reservationSuccessMessage}
                    bankAccount={bankAccount}
                    notice={notice}
                  />
                </aside>
              </div>
            </>,
          )}
          {panel(
            3,
            <>
              {" "}
              <section className="space-y-4">
                <h2 className="font-bold">알림 받을 연락처</h2>
                <p className="text-muted -mt-2 text-xs">
                  새 예약 신청이 들어오면 즉시 알려 드립니다. 둘 다 비워두면
                  사장님 알림은 보내지 않고, 손님에게만
                  접수·확정·취소·리마인드가 발송됩니다.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="전화번호 (SMS)" hint="숫자만, 010으로 시작.">
                    <input
                      name="adminNotifyPhone"
                      defaultValue={initial.adminNotifyPhone}
                      placeholder="01012345678"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="이메일">
                    <input
                      name="adminNotifyEmail"
                      type="email"
                      defaultValue={initial.adminNotifyEmail}
                      placeholder="owner@example.com"
                      className={inputClass}
                    />
                  </Field>
                </div>
              </section>{" "}
              <section className="space-y-4">
                <h2 className="font-bold">이메일 디자인</h2>
                <p className="text-muted -mt-2 text-xs">
                  발송되는 모든 이메일 카드에 공통으로 적용됩니다.
                </p>

                <Field
                  label="로고 이미지"
                  hint="헤더에 스튜디오 이름 대신 이미지로 표시됩니다. 비워두면 이름 텍스트로 표시됩니다."
                >
                  <input type="hidden" name="logoUrl" value={logoUrl} />
                  <div className="space-y-2">
                    {logoUrl ? (
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={logoUrl}
                          alt="로고 미리보기"
                          className="border-border h-12 rounded border bg-white object-contain px-2"
                          style={{ maxWidth: 160 }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setLogoUrl("");
                            mark(3);
                          }}
                          className="text-muted hover:text-foreground text-xs"
                        >
                          제거
                        </button>
                      </div>
                    ) : null}
                    <label
                      className={`border-border bg-surface hover:bg-surface-subtle inline-flex cursor-pointer items-center rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${logoUploading ? "pointer-events-none opacity-50" : ""}`}
                    >
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={logoUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setLogoError(null);
                          setLogoUploading(true);
                          try {
                            const url = await uploadLogoImage(file);
                            setLogoUrl(url);
                            mark(3);
                          } catch (err) {
                            setLogoError(
                              err instanceof Error
                                ? err.message
                                : "업로드 실패",
                            );
                          } finally {
                            setLogoUploading(false);
                            if (logoInputRef.current)
                              logoInputRef.current.value = "";
                          }
                        }}
                      />
                      {logoUploading
                        ? "올리는 중…"
                        : logoUrl
                          ? "다른 이미지로 교체"
                          : "이미지 올리기"}
                    </label>
                    {logoError ? <ErrorText>{logoError}</ErrorText> : null}
                  </div>
                </Field>

                <Field
                  label="브랜드 색상"
                  hint="메일 버튼 색상으로 사용됩니다. 비워두면 기본 어두운 색이 사용됩니다."
                >
                  <div className="flex items-center gap-2">
                    <input
                      name="brandColor"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="#4a90e2"
                      maxLength={7}
                      className={`${inputClass} font-mono`}
                    />
                    {color ? (
                      <span
                        className="border-border h-8 w-8 shrink-0 rounded border"
                        style={{ backgroundColor: color }}
                      />
                    ) : null}
                  </div>
                </Field>
              </section>
              <a href="/admin/emails" className="text-sm font-bold text-brand">
                발송 규칙 및 테스트 메일 관리 ›
              </a>
            </>,
          )}
          <div hidden={active !== 4} className="min-w-0">
            {tools}
          </div>
          {active === 5 && account}
        </div>
      </div>
    </div>
  );
}
