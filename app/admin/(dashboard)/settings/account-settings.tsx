"use client";
import { useActionState, useState } from "react";
type Result = { error?: string; message?: string; login?: boolean };
type Props = {
  email: string;
  pendingEmail?: string;
  change: (previous: Result, form: FormData) => Promise<Result>;
};
export function AccountSettings({ email, pendingEmail, change }: Props) {
  const [mode, setMode] = useState("email");
  const [result, action, busy] = useActionState(change, {});
  const input =
    "mt-1 block w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2.5 text-base text-gray-900";
  const isEmail = mode === "email";
  return (
    <details className="mb-6 max-w-xl rounded-xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-bold">
        관리자 계정 · 아이디 / 비밀번호 변경
      </summary>
      <p className="mt-4 text-sm">
        현재 아이디 <strong className="break-all">{email}</strong>
      </p>
      <p className="mt-1 text-xs text-muted">
        로그인 이메일만 변경되며 예약 알림과 메일 발송 주소는 유지됩니다.
      </p>
      {pendingEmail && (
        <p className="mt-2 break-all text-sm">
          이메일 인증 대기 중 · {pendingEmail}
        </p>
      )}
      {result.login ? (
        <p role="status" className="mt-4 text-sm">
          {result.message}{" "}
          <a className="font-bold underline" href="/admin/login">
            다시 로그인
          </a>
        </p>
      ) : (
        <>
          <div className="my-4 flex gap-2">
            {["email", "password"].map((k, i) => (
              <button
                key={k}
                type="button"
                disabled={busy}
                aria-pressed={mode === k}
                onClick={() => setMode(k)}
                className={
                  "flex-1 rounded-lg border border-border px-2 py-2.5 text-sm font-bold " +
                  (mode === k ? "bg-gray-900 text-white" : "")
                }
              >
                {i ? "비밀번호 변경" : "아이디 변경"}
              </button>
            ))}
          </div>
          <form key={mode} action={action} className="space-y-4 text-sm">
            <input type="hidden" name="mode" value={mode} />
            <input type="hidden" autoComplete="username" value={email} />
            <label className="block">
              현재 비밀번호
              <input
                name="current"
                type="password"
                autoComplete="current-password"
                required
                className={input}
              />
            </label>
            {isEmail ? (
              <>
                <label className="block">
                  새 아이디 (이메일)
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    maxLength={254}
                    required
                    className={input}
                  />
                </label>
                <p className="text-xs text-muted">
                  변경 요청 후 기존 주소와 새 주소로 온 인증 메일을 확인해
                  주세요. 인증이 끝나기 전까지 기존 아이디를 사용합니다.
                </p>
              </>
            ) : (
              <>
                <label className="block">
                  새 비밀번호 (12자 이상)
                  <input
                    name="next"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                    className={input}
                  />
                </label>
                <label className="block">
                  새 비밀번호 확인
                  <input
                    name="repeat"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    required
                    className={input}
                  />
                </label>
                <p className="text-xs text-muted">
                  변경 후 새 비밀번호로 다시 로그인해 주세요.
                </p>
              </>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-gray-900 py-3 font-bold text-white disabled:opacity-50"
              disabled={busy}
            >
              {busy
                ? "처리 중…"
                : isEmail
                  ? "이메일 변경 요청"
                  : "새 비밀번호 저장"}
            </button>
          </form>
          {result.error && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {result.error}
            </p>
          )}
          {result.message && (
            <p role="status" className="mt-3 break-all text-sm">
              {result.message}
            </p>
          )}
        </>
      )}
    </details>
  );
}
