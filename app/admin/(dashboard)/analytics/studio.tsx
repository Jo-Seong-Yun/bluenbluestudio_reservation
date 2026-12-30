"use client";
import { useState, useMemo } from "react";
import type { BookingEventRow as E } from "@/lib/supabase/database.types";
import { eventLabels } from "@/lib/analytics/shared";
import {
  day,
  shift,
  stages,
  group,
  attempts,
  sessions,
  views,
  completed,
  unique,
  pct,
  rate,
  progress,
  dwell,
} from "./metrics";
import "./studio.css";
const tabs = ["개요", "유입 분석", "상품 분석", "예약 전환", "행동 기록"];
const stamp = (e: E) =>
  new Date(Date.parse(e.occurred_at) + 32400000)
    .toISOString()
    .slice(5, 19)
    .replace("T", " ");
const rank = (rows: E[], key: (e: E) => string) =>
  Array.from(group(rows, key)).sort((a, b) => b[1].length - a[1].length);
const label = (e: E) => eventLabels[e.event_kind] || e.event_kind;
const field = (e: E) => [e.product_id, e.form_version, e.field_id].join(":");
type Props = {
  events: E[];
  products: { id: string; name: string }[];
  orders: {
    id: string;
    product_id: string | null;
    created_at: string;
    ref: string | null;
  }[];
  now: string;
};
export default function Studio({ events, products, orders, now }: Props) {
  const today = day(now);
  const [tab, T] = useState(0),
    [from, F] = useState(shift(today, -13)),
    [to, U] = useState(today);
  const [product, P] = useState(""),
    [source, S] = useState(""),
    [device, D] = useState(""),
    [minutes, M] = useState(30);
  const [step, H] = useState(-1),
    [lost, L] = useState(false),
    [kind, K] = useState(""),
    [query, Q] = useState(""),
    [limit, N] = useState(30),
    [question, W] = useState("");
  const [campaign, C] = useState(""),
    [url, V] = useState(""),
    [metric, B] = useState(0);
  const names = new Map(products.map((p) => [p.id, p.name]));
  const name = (k: string) => names.get(k) || "이름 없는 상품 " + k.slice(0, 5);
  const first = useMemo(
    () => new Map([...sessions(events)].map(([k, v]) => [k, v[0]])),
    [events],
  );
  const ref = (e: E) => first.get(e.session_id)?.ref?.trim() || "직접 방문";
  const dev = (e: E) => first.get(e.session_id)?.device || "미분류";
  const count = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const valid = count > 0 && count <= 366;
  const match = events.filter(
    (e) =>
      (!product || product === e.product_id) &&
      (!source || source === ref(e)) &&
      (!device || device === dev(e)),
  );
  const range = (a: string, b: string) =>
    match.filter((e) => day(e.occurred_at) >= a && day(e.occurred_at) <= b);
  const rows = valid ? range(from, to) : [],
    before = valid ? range(shift(from, -count), shift(from, -1)) : [];
  const doneIds = new Set(completed(events).map((e) => e.reservation_id));
  const extra = orders.filter(
    (o) =>
      !doneIds.has(o.id) &&
      (!product || o.product_id === product) &&
      day(o.created_at) >= from &&
      day(o.created_at) <= to,
  );
  const all = [...attempts(rows).values()].map((r) =>
    progress(r, Date.parse(now), minutes),
  );
  const eligible = all.filter(
    (a) => a.reached.length && (!a.done || a.reached.length === 5),
  );
  const selected = eligible.filter(
    (a) =>
      (step < 0 || a.reached.length > step) &&
      (!lost ||
        (a.closed && !a.done && (step < 0 || a.reached.length === step + 1))),
  );
  const stats = (r: E[]) => [
    sessions(r).size,
    views(r).length,
    attempts(r.filter((e) => e.event_kind === "form_view")).size,
    unique(r),
  ];
  const current = stats(rows),
    prev = stats(before);
  function clearLocal() {
    K("");
    Q("");
    N(30);
    W("");
  }
  function go(t: number, stage = -1, drop = false) {
    clearLocal();
    T(t);
    H(stage);
    L(drop);
    window.scrollTo(0, 0);
  }
  function reset() {
    P("");
    S("");
    D("");
    go(tab);
  }
  const pick = (
    title: string,
    value: string,
    set: (x: string) => void,
    items: string[],
    format: (s: string) => string = (x) => x,
  ) => (
    <select
      aria-label={title}
      value={value}
      onChange={(e) => {
        set(e.target.value);
        clearLocal();
        H(-1);
        L(false);
      }}
    >
      <option value="">{title}</option>
      {[...new Set(items)].map((k) => (
        <option key={k} value={k}>
          {format(k)}
        </option>
      ))}
    </select>
  );
  const filters = (
    <div className="tools">
      {pick(
        "전체 상품",
        product,
        P,
        [
          ...products.map((p) => p.id),
          ...events.map((e) => e.product_id || "").filter(Boolean),
        ],
        name,
      )}
      {pick("전체 유입", source, S, events.map(ref))}
      {pick("전체 기기", device, D, events.map(dev))}
      <button onClick={reset}>조건 해제</button>
    </div>
  );
  function breakdown(type: number) {
    const productMode = type === 2;
    const groups = rank(
      productMode ? rows.filter((e) => e.product_id) : rows,
      productMode ? (e) => e.product_id! : ref,
    ).sort((a, b) =>
      productMode
        ? views(b[1]).length - views(a[1]).length
        : sessions(b[1]).size - sessions(a[1]).size,
    );
    return (
      <article>
        <h3>
          {tabs[type]}{" "}
          {tab === 0 && <button onClick={() => go(type)}>전체보기 ›</button>}
        </h3>
        <small>
          {productMode ? "조회수 · 조회 세션" : "방문 세션"} / 접수 / 세션
          전환율
        </small>
        {groups.slice(0, tab ? undefined : 5).map(([k, r]) => (
          <div className="entry" key={k}>
            <div className="pair">
              <strong>{productMode ? name(k) : k}</strong>
              <span>
                {productMode ? views(r).length + " · " : ""}
                {sessions(productMode ? views(r) : r).size} / {unique(r)} /{" "}
                {rate(r, productMode)}
              </span>
            </div>
            <meter
              min={0}
              max={Math.max(
                1,
                productMode ? views(rows).length : sessions(rows).size,
              )}
              value={productMode ? views(r).length : sessions(r).size}
            />
            {tab !== 0 && (
              <div className="tools">
                {[3, 4].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      (productMode ? P : S)(k);
                      go(t);
                    }}
                  >
                    {tabs[t]} ›
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </article>
    );
  }
  function list(title: string, r: E[], key: (e: E) => string) {
    return (
      <article>
        <h3>{title}</h3>
        {rank(r, key).map(([k, v]) => (
          <div className="pair entry" key={k}>
            {k}
            <strong>{v.length}회</strong>
          </div>
        ))}
        {!r.length && <small>기록 없음</small>}
      </article>
    );
  }
  const funnel = (
    <article>
      <h3>
        예약 단계별 도달{" "}
        {tab === 0 && <button onClick={() => go(3)}>분석 ›</button>}
      </h3>
      <small>상품 상세부터 순서대로 이동한 시도 · 이탈률은 종료 기준</small>
      {stages.map((k, i) => {
        const a = eligible.filter((x) => x.reached.length > i),
          closed = a.filter((x) => x.closed),
          exit = closed.filter((x) => !x.done && x.reached.length === i + 1);
        const times = a
          .filter((x) => x.reached[i + 1])
          .map(
            (x) =>
              (Date.parse(x.reached[i + 1].occurred_at) -
                Date.parse(x.reached[i].occurred_at)) /
              1000,
          );
        return (
          <div className="entry" key={k}>
            <button
              className="pair"
              aria-pressed={step === i}
              onClick={() => go(3, i)}
            >
              {eventLabels[k]}
              <strong>{a.length}회 ›</strong>
            </button>
            <meter max={eligible.length || 1} value={a.length} />
            {tab === 3 && i < 4 && (
              <>
                <small>
                  다음 단계 {pct(closed.length - exit.length, closed.length)} ·
                  이탈 {pct(exit.length, closed.length)} ({exit.length}회)
                </small>
                <br />
                <small>이동 시간 평균 / 중앙값　{dwell(times)}</small>
              </>
            )}
          </div>
        );
      })}
      <small>
        경로 불완전 {all.length - eligible.length}회 별도 제외 · 진행 중{" "}
        {eligible.filter((a) => !a.closed).length}회
      </small>
    </article>
  );
  const scoped = step >= 0 || lost ? selected.flatMap((a) => a.rows) : rows;
  const related = question
    ? [...attempts(scoped).values()]
        .filter((r) => r.some((e) => field(e) === question))
        .flat()
    : scoped;
  const logs = [
    ...sessions(
      related.filter(
        (e) =>
          (!kind || e.event_kind === kind) &&
          [
            e.session_id,
            e.attempt_id,
            e.reservation_id,
            e.field_label,
            label(e),
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    ).values(),
  ].sort(
    (a, b) =>
      Date.parse(b[b.length - 1].occurred_at) -
      Date.parse(a[a.length - 1].occurred_at),
  );
  const byDay = group(rows, (e) => day(e.occurred_at)),
    old = group(before, (e) => day(e.occurred_at));
  const series = valid
    ? Array.from({ length: count }, (_, i) => {
        const d = shift(from, i);
        return {
          d,
          v: stats(byDay.get(d) || [])[metric],
          p: stats(old.get(shift(d, -count)) || [])[metric],
        };
      })
    : [];
  const peak = Math.max(1, ...series.flatMap((x) => [x.v, x.p]));
  const titles = ["방문 세션", "상품 조회", "신청서 진입 시도", "접수 완료"];
  function download() {
    const csv = [
      ["KST", "세션", "시도", "상품", "행동", "유입", "기기"],
      ...(tab === 4 ? logs.flat() : rows).map((e) => [
        day(e.occurred_at).slice(0, 5) + stamp(e),
        e.session_id,
        e.attempt_id,
        e.product_id && name(e.product_id),
        label(e),
        ref(e),
        dev(e),
      ]),
    ]
      .map((r) =>
        r
          .map(
            (x) =>
              '"' +
              String(x || "")
                .replace(/^([\s]*[=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv" }),
    );
    a.download = "studio-" + from + "-" + to + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const arrivals = [...sessions(rows).values()].map((r) => r[0]);
  const heat = group(
    arrivals,
    (e) => day(e.occurred_at) + " " + stamp(e).slice(6, 8),
  );
  const cells = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const [k, r] of heat)
    cells[new Date(k.slice(0, 10)).getUTCDay()][Number(k.slice(-2))] +=
      r.length;
  const max = Math.max(1, ...cells.flat());
  const detailTimes = all.flatMap((a) =>
    a.reached.length > 1
      ? [
          (Date.parse(a.reached[1].occurred_at) -
            Date.parse(a.reached[0].occurred_at)) /
            1000,
        ]
      : [],
  );
  return (
    <section className="studio5">
      <div className="pair">
        <h2>통계</h2>
        <small>
          한국 시간 · 마지막 기록{" "}
          {events.length
            ? day(events[events.length - 1].occurred_at) +
              " " +
              stamp(events[events.length - 1]).slice(6)
            : "없음"}
        </small>
      </div>
      <div className="tools">
        {[1, 7, 14, 30].map((n) => (
          <button
            key={n}
            aria-pressed={count === n && to === today}
            onClick={() => {
              F(shift(today, 1 - n));
              U(today);
            }}
          >
            {n === 1 ? "오늘" : n + "일"}
          </button>
        ))}
        <button
          onClick={() => {
            F(shift(today, -1));
            U(shift(today, -1));
          }}
        >
          어제
        </button>
        <input
          aria-label="시작일"
          type="date"
          max={today}
          value={from}
          onChange={(e) => F(e.target.value)}
        />
        <input
          aria-label="종료일"
          type="date"
          max={today}
          value={to}
          onChange={(e) => U(e.target.value)}
        />
      </div>
      <nav>
        {tabs.map((x, i) => (
          <button key={x} aria-pressed={tab === i} onClick={() => go(i)}>
            {x}
          </button>
        ))}
      </nav>
      {filters}
      <details>
        <summary>설정 · 내보내기 · 기존 기록</summary>
        <div className="tools">
          <label>
            이탈 기준{" "}
            <select value={minutes} onChange={(e) => M(Number(e.target.value))}>
              {[15, 30, 60, 120].map((m) => (
                <option key={m} value={m}>
                  {m}분
                </option>
              ))}
            </select>
          </label>
          <button onClick={download}>조회 이벤트 CSV</button>
          <a href="/admin/analytics?archive=1">
            이전 통계 · 메모 · 삭제 · 초기화
          </a>
          <a href="/admin/analytics/audit">보존 이력</a>
        </div>
        <small>
          관리자 활동 제외 · 세션의 첫 유입과 기기 기준 · 선택 기간 내 이벤트만
          분석 · 전환율은 접수 세션 비율 · 이탈 기준은 현재 화면에만 적용
        </small>
      </details>
      {!valid ? (
        <p>시작일부터 최대 366일까지 선택해 주세요.</p>
      ) : (
        <>
          {!rows.length && (
            <p>
              선택 조건에 해당하는 행동 기록이 없습니다. 수집 여부를 확인해
              주세요.
            </p>
          )}
          {!!extra.length && !source && !device && (
            <p>
              완료 로그가 없는 고객 접수 {extra.length}건은 행동 통계에서
              제외했습니다.
            </p>
          )}
          {tab === 0 && (
            <>
              <div className="cards">
                {titles.map((title, i) => (
                  <button
                    key={title}
                    aria-pressed={metric === i}
                    onClick={() => B(i)}
                  >
                    {title}
                    <strong>{rows.length ? current[i] : "—"}</strong>
                    <small>
                      {before.length && rows.length
                        ? "직전 " +
                          count +
                          "일 대비 " +
                          (current[i] - prev[i] > 0 ? "+" : "") +
                          (current[i] - prev[i])
                        : "비교 기록 부족"}
                    </small>
                  </button>
                ))}
              </div>
              <article>
                <h3>
                  {titles[metric]} 추이{" "}
                  <small>파랑 이번 기간 · 회색 직전 기간</small>
                </h3>
                <div className="chart">
                  {series.map((x) => (
                    <div key={x.d} title={x.d + " / " + x.v + " · " + x.p}>
                      <small>{x.v}</small>
                      <div>
                        <i style={{ height: (x.p / peak) * 100 + "%" }} />
                        <i style={{ height: (x.v / peak) * 100 + "%" }} />
                      </div>
                      <small>{x.d.slice(5)}</small>
                    </div>
                  ))}
                </div>
              </article>
              <div className="cols">
                {breakdown(1)}
                {breakdown(2)}
                {funnel}
                {list("방문 기기 · 세션", arrivals, dev)}
              </div>
            </>
          )}
          {tab === 1 && (
            <div className="cols">
              {breakdown(1)}
              {list("기기별 세션", arrivals, dev)}
              <article>
                <h3>방문 시간대</h3>
                <small>세션 첫 기록 · 0시부터 23시까지</small>
                {cells.map((line, i) => (
                  <div className="heat" key={i}>
                    {"일월화수목금토"[i]}
                    {line.map((n, j) => (
                      <button
                        key={j}
                        title={j + "시 " + n + "회"}
                        aria-label={j + "시 " + n + "회"}
                        style={{
                          background:
                            "rgba(36,91,245," + (0.05 + (0.95 * n) / max) + ")",
                        }}
                        onClick={(e) => {
                          e.currentTarget.parentElement!.parentElement!.querySelector(
                            "output",
                          )!.textContent =
                            "일월화수목금토"[i] +
                            "요일 " +
                            j +
                            "시 · " +
                            n +
                            "세션";
                        }}
                      />
                    ))}
                  </div>
                ))}
                <output>칸을 선택하면 방문 수를 확인할 수 있습니다.</output>
              </article>
              <article>
                <h3>유입 링크 만들기</h3>
                <input
                  placeholder="상품 또는 예약 주소"
                  aria-label="주소"
                  value={url}
                  onChange={(e) => V(e.target.value)}
                />
                <input
                  placeholder="예: instagram_profile"
                  aria-label="유입 이름"
                  value={campaign}
                  onChange={(e) => C(e.target.value)}
                />
                {campaign.trim() &&
                  /^https?:\/\//.test(url) &&
                  URL.canParse(url) && (
                    <textarea
                      readOnly
                      aria-label="추적 링크"
                      onFocus={(e) => e.target.select()}
                      value={(() => {
                        const u = new URL(url);
                        u.searchParams.set("ref", campaign.trim());
                        return u.href;
                      })()}
                    />
                  )}
              </article>
            </div>
          )}
          {tab === 2 && (
            <div className="cols">
              {breakdown(2)}
              <article>
                <h3>상세에서 일정 선택까지</h3>
                <strong>{dwell(detailTimes)}</strong>
                <p>평균 / 중앙값 · 다음 화면까지 이동한 시도 기준</p>
                <button onClick={() => go(3)}>전환 분석 ›</button>
              </article>
              {list(
                "희망 날짜 선택",
                rows.filter((e) => e.event_kind === "date_select"),
                (e) => String(e.event_details?.date || "날짜 미기록"),
              )}
              {list(
                "희망 시간 선택",
                rows.filter((e) => e.event_kind === "time_select"),
                (e) => String(e.event_details?.time || "시간 미기록"),
              )}
            </div>
          )}
          {tab === 3 && (
            <div className="cols">
              {funnel}
              <div>
                <article>
                  <h3>{step < 0 ? "전체 과정" : eventLabels[stages[step]]}</h3>
                  <button onClick={() => go(4, step)}>관련 행동 기록 ›</button>
                  {step !== 4 && (
                    <button onClick={() => go(4, step, true)}>
                      이탈 기록 ›
                    </button>
                  )}
                  <p>
                    마지막 행동 후 {minutes}분이 지난 미접수 시도를 이탈로
                    분류합니다.
                  </p>
                </article>
                {list(
                  "이탈 직전 행동",
                  selected
                    .filter((a) => a.closed && !a.done)
                    .map((a) => a.rows[a.rows.length - 1]),
                  label,
                )}
              </div>
              <article>
                <h3>문항별 진입 / 검증 완료 / 미완료</h3>
                {rank(
                  scoped.filter(
                    (e) => e.field_id && e.event_kind === "field_view",
                  ),
                  field,
                ).map(([k, r]) => {
                  const starts = attempts(r),
                    ok = attempts(
                      scoped.filter(
                        (e) => field(e) === k && e.event_kind === "field_valid",
                      ),
                    );
                  const n = [...starts.keys()].filter((id) =>
                    ok.has(id),
                  ).length;
                  return (
                    <button
                      className="pair entry"
                      key={k}
                      onClick={() => {
                        go(4, step);
                        W(k);
                      }}
                    >
                      {r[0].field_label} · {name(r[0].product_id || "")}
                      <strong>
                        {starts.size} / {n} / {starts.size - n} ›
                      </strong>
                    </button>
                  );
                })}
                <small>
                  상품과 신청서 버전별 집계 · 검증 미완료는 이탈과 다릅니다.
                </small>
              </article>
              {list(
                "오류 유형",
                scoped.filter(
                  (e) => e.error_code || e.event_kind.endsWith("_error"),
                ),
                (e) => e.error_code || label(e),
              )}
            </div>
          )}
          {tab === 4 && (
            <article>
              <h3>방문 기록 · {logs.length}세션</h3>
              <div className="tools">
                {step >= 0 && (
                  <button onClick={() => go(4)}>
                    {eventLabels[stages[step]]} ×
                  </button>
                )}
                {lost && <button onClick={() => L(false)}>이탈만 ×</button>}
                {question && <button onClick={() => W("")}>선택 문항 ×</button>}
                <input
                  placeholder="세션·시도·접수 ID 또는 문항"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
                <select
                  aria-label="행동 종류"
                  value={kind}
                  onChange={(e) => K(e.target.value)}
                >
                  <option value="">전체 행동</option>
                  {Object.entries(eventLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              {logs.slice(0, limit).map((r) => (
                <details key={r[0].session_id}>
                  <summary>
                    {stamp(r[0])}　{ref(r[0])} · {dev(r[0])}　{r.length}건 ·{" "}
                    {label(r[r.length - 1])}
                  </summary>
                  <small>세션 {r[0].session_id}</small>
                  {r.map((e) => (
                    <div className="entry" key={e.id}>
                      <div className="pair">
                        {stamp(e)}
                        <strong>
                          {label(e)} {e.field_label} {e.error_code}
                        </strong>
                      </div>
                      <small>
                        {e.product_id && name(e.product_id)}{" "}
                        {e.attempt_id && "시도 " + e.attempt_id}{" "}
                        {e.reservation_id && "접수 " + e.reservation_id}
                      </small>
                      {e.event_details &&
                        Object.keys(e.event_details).length > 0 && (
                          <pre>{JSON.stringify(e.event_details)}</pre>
                        )}
                    </div>
                  ))}
                </details>
              ))}
              {limit < logs.length && (
                <button onClick={() => N(limit + 30)}>30개 더 보기</button>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}
