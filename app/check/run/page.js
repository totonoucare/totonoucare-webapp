// app/check/run/page.js
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell, { Module, ModuleHeader } from "@/components/layout/AppShell";
import Button from "@/components/ui/Button";
import SymptomPicker from "@/components/condition/SymptomPicker";
import { getQuestions, pruneCheckAnswers } from "@/lib/diagnosis/v2/questions";
import { IconCheck } from "@/components/illust/icons/check";
import { supabase } from "@/lib/supabaseClient";
import { CHECK_SIGNUP_HREF, CHECK_DRAFT_KEY, clearCheckDraft } from "@/lib/checkRegistration";
import { completeConstitutionCheck } from "@/lib/completeConstitutionCheck";
import { clearPendingDiagnosisAttach, setPendingDiagnosisAttach } from "@/lib/pendingDiagnosisAttach";
import { setTemporaryResult } from "@/lib/guestExperienceClient";
import { trackV126 } from "@/lib/experienceFunnelV126";
import { trackFunnel } from "@/lib/funnelClient";

function ProgressBar({ current, total, choosingSymptoms }) {
  const safeTotal = Math.max(1, total || 1);
  const safeCurrent = Math.min(Math.max(current || 1, 1), safeTotal);
  const pct = Math.round((safeCurrent / safeTotal) * 100);

  return (
    <div className="px-2">
      <div className="mb-2 flex items-end justify-between">
        <div className="text-[12px] font-black uppercase tracking-widest text-slate-400">
          {choosingSymptoms ? "不調の選択" : <>Question <span className="text-[14px] text-slate-900">{safeCurrent}</span> / {safeTotal}</>}
        </div>
        <div className="text-[12px] font-black text-slate-400">{choosingSymptoms ? "回答に応じて、あと1問" : pct + "%"}</div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-black/5">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const PENDING_KEY = CHECK_DRAFT_KEY;

export default function CheckRunPage() {
  const router = useRouter();
  useEffect(() => { trackV126("check_start"); }, []);

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState("");
  const submittingRef = useRef(false);
  const createdResultRef = useRef("");

  useEffect(() => {
    let active = true;
    let authChanged = false;
    function acceptSession(currentSession) {
      if (!active) return;
      setSession(currentSession || null);
      setLoadingAuth(false);
      setAuthError("");

    }
    if (!supabase) {
      setAuthError("ログイン状態を確認できませんでした。もう一度お試しください。");
      setLoadingAuth(false);
      return;
    }
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      authChanged = true;
      acceptSession(currentSession);
    });
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || authChanged) return;
      if (sessionError) throw sessionError;
      acceptSession(data?.session);
    }).catch(() => {
      if (!active || authChanged) return;
      setAuthError("ログイン状態を確認できませんでした。もう一度お試しください。");
      setLoadingAuth(false);
    });
    return () => {
      active = false;
      subscription?.subscription?.unsubscribe?.();
    };
  }, [router]);

  const questions = useMemo(() => getQuestions(answers), [answers]);
  const total = questions.length;

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PENDING_KEY);
      if (!raw) {
        setHydrated(true);
        return;
      }

      const saved = pruneCheckAnswers(JSON.parse(raw));
      if (!saved || typeof saved !== "object") {
        setHydrated(true);
        return;
      }

      setAnswers(saved);

      const savedQuestions = getQuestions(saved);
      const idx = savedQuestions.findIndex((qq) => {
        const v = saved?.[qq.key];
        if (qq.type === "multi" || qq.type === "symptom_groups") return !Array.isArray(v) || v.length === 0;
        return v === undefined || v === null || v === "";
      });

      setStep(idx === -1 ? Math.max(0, savedQuestions.length - 1) : idx);
    } catch {
      // noop
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (step <= total - 1) return;
    setStep(Math.max(0, total - 1));
  }, [hydrated, step, total]);

  function persist(next) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(next));
    } catch {
      // noop
    }
  }

  useEffect(() => {
    if (!hydrated) return;
    window.scrollTo(0, 0);
  }, [step, hydrated]);

  const q = questions[step];
  const ansKey = q?.key;

  const rawSelected = ansKey ? answers?.[ansKey] : undefined;
  const isGrouped = q?.type === "symptom_groups";
  const isMulti = q?.type === "multi" || isGrouped;
  const selected = isMulti
    ? Array.isArray(rawSelected)
      ? rawSelected
      : []
    : rawSelected;

  const canGoNext = isMulti ? selected.length > 0 : Boolean(selected);
  const isLast = step === total - 1;

  function pick(value) {
    if (!ansKey || !q || submittingRef.current || createdResultRef.current) return;


    setAnswers((prev) => {
      let next = { ...prev };

      if (q.type === "multi") {
        const max = Number(q.max || 2);
        const cur = Array.isArray(prev?.[ansKey]) ? prev[ansKey] : [];

        if (value === "none") {
          next[ansKey] = ["none"];
        } else {
          const base = cur.filter((v) => v !== "none");

          let updated;
          if (base.includes(value)) {
            updated = base.filter((v) => v !== value);
          } else {
            updated = base.length >= max ? [...base.slice(1), value] : [...base, value];
          }

          next[ansKey] = updated;
        }
      } else {
        next[ansKey] = value;
      }

      next = pruneCheckAnswers(next);
      persist(next);
      return next;
    });

    setError("");
  }

  function pickRecentSymptoms(values) {
    if (submittingRef.current || createdResultRef.current) return;
    setAnswers((previous) => {
      const next = pruneCheckAnswers({ ...previous, recent_symptoms: values });
      delete next.symptom_focus;
      persist(next);
      return next;
    });
    setError("");
  }

  function next() {
    if (!canGoNext || submittingRef.current || createdResultRef.current) return;
    setError("");
    setStep((s) => Math.min(s + 1, total - 1));
  }

  function back() {
    if (submittingRef.current || createdResultRef.current) return;
    setError("");
    setStep((s) => Math.max(s - 1, 0));
  }

  async function submit() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");

    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      const eventId = await completeConstitutionCheck({
        answers,
        requestResultExplanation: true,
        accessToken: token,
        eventId: createdResultRef.current,
        onCreated: (id) => {
          createdResultRef.current = id;
          if (!token) setTemporaryResult(id);
          trackV126("check_completed");
          setPendingDiagnosisAttach({ resultId: id, nextPath: `/result/${encodeURIComponent(id)}?from=check_complete` });
        },
        onSaved: () => trackFunnel("result_save_success"),
      });
      if (token) clearPendingDiagnosisAttach();

      clearCheckDraft();

      router.push(`/result/${encodeURIComponent(eventId)}?from=check_complete`);
    } catch (e) {
      if (e?.status === 401) {
        const id = createdResultRef.current;
        router.replace(id
          ? `/signup?result=${encodeURIComponent(id)}&next=${encodeURIComponent(`/result/${encodeURIComponent(id)}?from=check_complete`)}`
          : CHECK_SIGNUP_HREF);
        return;
      }
      if (createdResultRef.current) trackFunnel("result_save_error");
      setError(createdResultRef.current
        ? "体質結果は作成できましたが、アカウントへの保存に失敗しました。「保存を再試行」を押してください。"
        : e?.message || String(e));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (authError) {
    return (
      <AppShell title="体質チェック">
        <Module>
          <ModuleHeader icon={<IconCheck />} title="接続を確認してください" />
          <div className="space-y-4 px-5 pb-6 pt-4">
            <p role="alert" className="text-sm font-bold leading-7 text-slate-700">{authError}</p>
            <Button onClick={() => window.location.reload()} className="w-full">もう一度確認する</Button>
          </div>
        </Module>
      </AppShell>
    );
  }

  if (!hydrated || loadingAuth) {
    return (
      <AppShell title="体質チェック">
        <Module>
          <ModuleHeader icon={<IconCheck />} title="読み込み中" sub={"質問を準備しています"} />
          <div className="px-5 pb-6 pt-4">
            <div className="rounded-[20px] bg-white p-5 ring-1 ring-[var(--ring)]">
              <div className="text-sm font-bold text-slate-700">読み込み中…</div>
            </div>
          </div>
        </Module>
      </AppShell>
    );
  }

  if (!q) {
    return (
      <AppShell title="体質チェック">
        <Module>
          <ModuleHeader icon={<IconCheck />} title="エラー" sub="質問が見つかりませんでした" />
          <div className="space-y-3 px-5 pb-6 pt-4">
            <div className="rounded-[20px] bg-white p-5 ring-1 ring-[var(--ring)]">
              <div className="text-sm font-bold text-slate-700">質問が見つかりません。</div>
            </div>
            <Button onClick={() => router.push("/")}>ホームへ</Button>
          </div>
        </Module>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="体質チェック"
      headerLeft={
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[12px] font-extrabold text-slate-700 shadow-sm ring-1 ring-[var(--ring)] active:scale-[0.99]"
        >
          ← 戻る
        </button>
      }
      headerRight={
        <button
          type="button"
          onClick={() => router.push("/check")}
          className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[12px] font-extrabold text-slate-700 shadow-sm ring-1 ring-[var(--ring)] active:scale-[0.99]"
        >
          中断
        </button>
      }
    >
      <Module className="mb-8">
        <div className="space-y-6 px-5 pb-6 pt-6">
          <ProgressBar current={step + 1} total={isGrouped ? Math.min(21, step + 2) : total} choosingSymptoms={isGrouped && step + 1 < 21} />

          {step === 0 ? (
            <div className="rounded-[22px] bg-[color-mix(in_srgb,var(--mint),white_68%)] px-5 py-4 text-[13px] font-bold leading-6 text-slate-650 ring-1 ring-[color-mix(in_srgb,var(--accent),white_78%)]">
              ここ3か月ほどの普段の傾向で答えてください。一時的な病気・けが・特別に忙しかった時期は除いて考えます。
            </div>
          ) : null}

          <div className="rounded-[32px] bg-white p-6 shadow-[0_12px_24px_-12px_rgba(0,0,0,0.05)] ring-1 ring-[var(--ring)]">
            {q.block === "CONTEXT" && (
              <p className="mb-2 text-xs font-bold text-[#286C59]">ケアを選ぶための最後の1問</p>
            )}
            <div className="whitespace-pre-wrap text-[17px] font-black leading-[1.6] tracking-tight text-slate-900">
              {q.title}
            </div>

            {isGrouped ? (
              <div className="mt-3 space-y-4">
                <p className="text-sm leading-6 text-slate-600">当てはまる項目を開いて、近い症状を選んでください。複数選べます。</p>
                <SymptomPicker value={selected} onChange={pickRecentSymptoms}
                  disabled={submitting || Boolean(createdResultRef.current)} />
              </div>
            ) : (
              <div className="mt-6 space-y-2.5">
              {q.options.map((opt) => {
                const isSel = isMulti
                  ? selected.includes(opt.value)
                  : selected === opt.value;

                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => pick(opt.value)}
                    disabled={submitting || Boolean(createdResultRef.current)}
                    className={[
                      "w-full rounded-[20px] px-5 py-4 text-left transition-all duration-200",
                      isSel
                        ? "bg-[color-mix(in_srgb,var(--mint),white_70%)] ring-2 ring-[var(--accent)] shadow-sm"
                        : "bg-white ring-1 ring-[var(--ring)] hover:bg-slate-50 hover:ring-slate-300",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div
                          className={[
                            "text-[15px] font-extrabold",
                            isSel ? "text-[var(--accent-ink)]" : "text-slate-800",
                          ].join(" ")}
                        >
                          {opt.label}
                        </div>

                        {opt.hint ? (
                          <div
                            className={[
                              "mt-1.5 text-[12px] font-bold",
                              isSel
                                ? "text-[var(--accent-ink)]/70"
                                : "text-slate-500",
                            ].join(" ")}
                          >
                            {opt.hint}
                          </div>
                        ) : null}
                      </div>

                      <div
                        className={[
                          "grid h-6 w-6 shrink-0 place-items-center rounded-full ring-1 transition-all duration-200",
                          isSel
                            ? "bg-[var(--accent)] text-white ring-[var(--accent)]"
                            : "bg-slate-50 text-transparent ring-slate-200",
                        ].join(" ")}
                      >
                        <svg
                          viewBox="0 0 14 14"
                          fill="none"
                          className="h-3.5 w-3.5"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 7.5L6 10.5L11 3.5" />
                        </svg>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}

            {q.type === "multi" ? (
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[12px] font-extrabold text-slate-500 ring-1 ring-inset ring-slate-200/50">
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-4 w-4 text-slate-400"
                >
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z"
                    clipRule="evenodd"
                  />
                </svg>
                最大{q.max || 2}つまで（「特にない・わからない」は単独）
              </div>
            ) : null}

            {error ? (
              <div className="mt-4 rounded-[16px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                {error}
              </div>
            ) : null}

            {isLast && (
              <p id="result-ai-notice" className="mt-6 text-[13px] leading-6 text-slate-600">
                ボタンを押すと、体質の傾向や選んだ不調をOpenAIに送り、結果の解説を作ります。
              </p>
            )}
            <div className={`${isLast ? "mt-3" : "mt-8"} flex items-center gap-3`}>
              <Button
                variant="ghost"
                onClick={back}
                disabled={step === 0 || submitting || Boolean(createdResultRef.current)}
                className="flex-1 bg-slate-50 ring-1 ring-slate-200/50"
              >
                戻る
              </Button>

              {!isLast ? (
                <Button
                  onClick={next}
                  disabled={!canGoNext || submitting}
                  className="flex-[2] shadow-md"
                >
                  次へ
                </Button>
              ) : (
                <Button
                  onClick={submit}
                  aria-describedby="result-ai-notice"
                  disabled={!canGoNext || submitting}
                  className="flex-[2] shadow-md"
                >
                  {submitting ? "保存中…" : createdResultRef.current ? "保存を再試行" : "体質トリセツを見る"}
                </Button>
              )}
            </div>

            <div className="mt-5 text-center text-[12px] font-extrabold text-slate-400">
              {q.block === "CONTEXT" ? "この回答で体質の点数は変わりません。" : "迷ったときは、より普段に近い方を選んでください。"}
            </div>
          </div>
        </div>
      </Module>
    </AppShell>
  );
}
