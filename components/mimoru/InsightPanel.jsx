"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useMimoru } from "./MimoruProvider";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";
import { trackJourney } from "@/lib/journeyClient";

export const FORECAST_AI_NOTICE = "予報とケアの解説には、体質の傾向・記録した不調や気分・天気・提案するケアの情報をOpenAIに送ります。";

export function useMimoruInsight(request, enabled = true) {
  const mimoru = useMimoru();
  const key = JSON.stringify(request);
  const [attempt, setAttempt] = useState(0);
  const [consentSaving, setConsentSaving] = useState(false);
  const [consentError, setConsentError] = useState("");
  const weatherAdvice = request.kind === "weather_advice";
  const forecast = request.kind === "forecast" || weatherAdvice;
  const [state, setState] = useState({ key: "", loading: false, data: null, error: "", code: "" });
  const fetchData = mimoru?.fetchData;
  const userId = mimoru?.userId;
  const cache = mimoru?.insightCache;
  useEffect(() => {
    if (!enabled || !userId || !fetchData) return;
    const abort = new AbortController();
    let disposed = false, timer, count = 0;
    setState({ key, loading: true, data: cache?.get(key) || null, error: "", code: "" });
    const run = async () => {
      try {
        const response = await fetchData("/api/mimoru/insights", { method: "POST", body: key, signal: abort.signal });
        if (disposed) return;
        if (response.state === "pending") {
          if (++count > (weatherAdvice ? 12 : 90)) throw new Error("AI解説を準備しています。しばらくしてからお試しください。");
          timer = setTimeout(run, 2000);
          return;
        }
        if (response.insight && cache) {
          cache.delete(key);
          cache.set(key, response.insight);
          if (cache.size > 48) cache.delete(cache.keys().next().value);
        }
        setState({ key, loading: false, data: response.insight, error: "", code: "", forecastOnly: response.forecast_only === true });
      } catch (error) {
        if (!disposed && error.name !== "AbortError") {
          cache?.delete(key);
          setState({ key, loading: false, data: null, error: error.message, code: error.code || "" });
        }
      }
    };
    run();
    const refresh = () => {
      cache?.clear();
      setState({ key, loading: true, data: null, error: "", code: "" });
      setAttempt(x => x + 1);
    };
    window.addEventListener("mimoru:consent-changed", refresh);
    return () => { disposed = true; abort.abort(); clearTimeout(timer); window.removeEventListener("mimoru:consent-changed", refresh); };
  }, [key, enabled, userId, fetchData, cache, attempt, weatherAdvice]);
  const updateConsent = useCallback(async (accept) => {
    setConsentSaving(true);
    setConsentError("");
    try {
      if (accept) {
        await fetchData("/api/records/consent", {
          method: "POST",
          body: JSON.stringify(forecast ? { consent: true, scope: "forecast" } : { consent: true }),
        });
      } else {
        await fetchData("/api/records/consent?scope=forecast", { method: "DELETE" });
      }
      window.dispatchEvent(new Event("mimoru:consent-changed"));
    } catch (error) {
      if (error.name !== "AbortError") setConsentError(error.message);
    } finally {
      setConsentSaving(false);
    }
  }, [fetchData, forecast]);
  const current = state.key === key ? state : { loading: Boolean(enabled && userId), data: cache?.get(key) || null, error: "", code: "" };
  return {
    ...current,
    loading: current.loading || (consentSaving && !current.data),
    available: Boolean(userId && enabled),
    consentSaving,
    consentError,
    acceptConsent: () => updateConsent(true),
    revokeForecastConsent: () => updateConsent(false),
    retry: () => setAttempt(x => x + 1),
  };
}

export default function InsightPanel({ insight, part = "overview", title, context = null, children, statusOnly = false, fallback = null, embedded = false, renderOverview = null }) {
  const m = useMimoru();
  const ref = useRef(null);
  const noticeId = useId();
  const data = insight?.data;
  const text = part === "forecast" ? data?.daily_summary : data?.overview;
  useEffect(() => {
    const element = statusOnly ? document.querySelector(part === "weather" ? "[data-mimoru-weather-connections]" : "[data-mimoru-care-connections]") : ref.current;
    if (!data || !element) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(x => x.isIntersecting)) {
        trackJourney(part === "forecast" ? "forecast_insight_view" : "result_insight_view");
        observer.disconnect();
      }
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [data, part, statusOnly]);
  if (!insight?.available) return null;
  if (statusOnly && data && !(part === "forecast" && insight.forecastOnly)) return null;
  return <section ref={ref} className="text-left" data-mimoru-insight={part}>
    {!statusOnly && !embedded ? <div className="mb-2 flex min-w-0 items-center gap-2"><GuideBotAvatar mood={insight.loading ? "thinking" : "insight"} className="h-9 w-9 shrink-0" />
      <h3 className="min-w-0 text-[14px] font-black leading-6 text-[#24564C]">{title}</h3></div> : null}
    {fallback && !data ? <p className="whitespace-pre-wrap text-[14px] font-medium leading-7 text-slate-700">{fallback}</p> : null}
    {insight.loading && !data ? <div role="status" className="mt-2 text-[12px] leading-6 text-slate-500">{embedded ? "ミモルが回答を読み解いているよ…" : "ミモルが解説を準備しています…"}</div>
      : insight.code === "ai_consent_required" && part === "forecast" ? <div className="mt-2 text-[12px] leading-5 text-slate-600">
        <p id={noticeId}>{FORECAST_AI_NOTICE}</p>
        <button type="button" aria-describedby={noticeId} onClick={insight.acceptConsent}
          className="min-h-10 font-bold text-[#2F816E] underline underline-offset-4">ミモルの解説を読む</button>
      </div>
      : insight.code === "ai_consent_required" ? <div className="text-[12px] leading-6 text-slate-600">
        体質・選んだ不調・天気・ケアの情報をOpenAIに送り、関連の見立てを説明します。
        氏名・メール・住所・体質チェックの全回答は自動送信しません。相談時の入力や記録メモは送信対象です。
        <button type="button" onClick={insight.acceptConsent} className="mt-2 block min-h-11 rounded-xl bg-[#349B83] px-4 py-2.5 font-bold text-white">共有内容を確認してAI解説を見る</button>
      </div>
      : insight.error ? <div className="text-[12px] leading-6 text-slate-500" role="status">{insight.error}
        <button type="button" onClick={insight.retry} className="ml-2 min-h-10 font-bold text-[#2F816E] underline underline-offset-2">もう一度試す</button></div>
      : data ? <>
        {part === "overview" && renderOverview && !statusOnly ? renderOverview(data)
          : text && !statusOnly ? <p className={embedded ? "whitespace-pre-line text-sm leading-7 text-[#264D42]" : "whitespace-pre-wrap text-[14px] font-medium leading-7 text-slate-700"}>{text}</p> : null}
        {children}
        {context ? <button type="button" onClick={() => m.openChat({ context, prompt: "この見立てについて、もう少し詳しく教えて。" })}
          className="mt-3 min-h-10 text-[12px] font-bold text-[#2F816E] underline underline-offset-4">この見立てについて質問する</button> : null}
      </> : null}
    {part === "forecast" && insight.forecastOnly && data ? (
      <details className="mt-1 text-[12px] leading-6 text-slate-600">
        <summary className="w-fit cursor-pointer">解説の設定</summary>
        <button type="button" onClick={insight.revokeForecastConsent} disabled={insight.consentSaving}
          className="min-h-10 font-bold text-[#2F816E] underline underline-offset-4">予報のAI解説をオフにする</button>
      </details>
    ) : null}
    {insight.consentError ? <p role="status" className="mt-1 text-[12px] leading-6 text-slate-600">{insight.consentError}</p> : null}
  </section>;
}

