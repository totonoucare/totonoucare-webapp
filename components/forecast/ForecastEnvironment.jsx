import { useId, useState } from "react";
import { IconAttention, IconChevron } from "@/components/illust/icons/app";
import { WeatherIcon } from "@/components/illust/icons/weather";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";
import { buildWeatherAdvice, environmentPeriodLabel } from "@/lib/radar_v1/environmentPresentation";
import { buildPressureForecastPresentation } from "@/lib/radar_v1/pressureForecastPresentation";
import { FORECAST_AI_NOTICE, useMimoruInsight } from "@/components/mimoru/InsightPanel";

function formatRange(min, max) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return "";
  const from = Math.round(min * 10) / 10;
  const to = Math.round(max * 10) / 10;
  return from === to ? `${from}℃` : `${from}〜${to}℃`;
}

function PeriodMetrics({ period, showTime = true }) {
  const temperature = formatRange(period?.temp_min_c, period?.temp_max_c);
  const dew = formatRange(period?.dew_min_c, period?.dew_max_c);
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-600">
      {showTime && period && <span className="font-bold">{environmentPeriodLabel(period)}</span>}
      {temperature && <span>外気温 {temperature}</span>}
      {dew && <span>露点 {dew}</span>}
    </div>
  );
}

function EnvironmentWarning({ caution }) {
  const { lead, otherPeriods, name, label, detail } = caution;
  return (
    <article className="space-y-2 rounded-[20px] bg-[#FFF3E9] px-4 py-3.5 text-[#714624] ring-1 ring-[#EBD1B9]">
      <h3 className="flex items-center gap-2 text-sm font-black">
        <IconAttention className="h-5 w-5 shrink-0" />
        {name || label}
      </h3>
      {lead && <PeriodMetrics period={lead} />}
      {detail && <p className="text-sm leading-6">{detail}</p>}
      {otherPeriods.length > 0 && (
        <details className="border-t border-current/10 pt-2 text-xs">
          <summary className="cursor-pointer font-bold">ほかの時間帯</summary>
          <ul className="mt-2 space-y-3">
            {otherPeriods.map((period, index) => <li key={index}><PeriodMetrics period={period} /></li>)}
          </ul>
        </details>
      )}
    </article>
  );
}

function WeatherFeatureRow({ triggerKey, label, time, attention = false, children }) {
  const rowClass = "grid min-h-11 grid-cols-[minmax(0,1fr)_auto_14px] items-center gap-2 px-3 py-2";
  const content = (
    <>
      <span className="flex items-center gap-2 text-sm font-bold text-[#24473B]">
        <WeatherIcon triggerKey={triggerKey} className="h-6 w-6 shrink-0" />
        {label}
      </span>
      <span className={`text-right text-xs font-semibold tabular-nums ${attention ? "rounded-lg bg-[#FAEED1] px-2 py-1 text-[#775319]" : "text-slate-600"}`}>
        {attention && <span className="mr-1.5 text-[10px] font-bold">注意</span>}
        {time}
      </span>
      {children && <IconChevron className="h-3.5 w-3.5 text-[#4B6D61] group-open/feature:rotate-90" />}
    </>
  );

  return (
    <li>
      {children ? (
        <details className="group/feature">
          <summary className={`${rowClass} cursor-pointer list-none rounded-xl hover:bg-[#F3F8F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden`}>
            {content}
          </summary>
          <div className="px-3 pb-2">
            {children}
          </div>
        </details>
      ) : <div className={rowClass}>{content}</div>}
    </li>
  );
}

function EnvironmentFactorRow({ factor }) {
  const { key, label, periods } = factor;
  const [first] = periods;
  const hasDetails = periods.length > 1
    || formatRange(first.temp_min_c, first.temp_max_c) || formatRange(first.dew_min_c, first.dew_max_c);

  return (
    <WeatherFeatureRow triggerKey={key} label={label} time={`${first.time || ""}${periods.length > 1 ? " ほか" : ""}`}>
      {hasDetails ? (
        <div className="space-y-2 rounded-xl bg-[#F3F8F5] px-3 py-2">
          {periods.map((period, index) => <PeriodMetrics key={index} period={period} showTime={periods.length > 1} />)}
        </div>
      ) : null}
    </WeatherFeatureRow>
  );
}

function PressureFeatureRows({ state, windows }) {
  if (state === "unavailable") return null;
  const rows = windows.map(({ direction, time, label }) => (
    <WeatherFeatureRow key={direction} triggerKey={`pressure_${direction}`} label={label} time={time} attention={state === "attention"} />
  ));
  if (state === "attention") {
    return rows.length ? rows : <WeatherFeatureRow triggerKey="pressure_shift" label="気圧の変化" time="時間帯未確定" attention />;
  }
  if (!rows.length) return null;
  return (
    <WeatherFeatureRow triggerKey="pressure_shift" label="気圧の変化" time="注意時間帯なし">
      <ul role="list" aria-label="気圧が動く時間帯" className="divide-y divide-[#DEEAE2] rounded-xl bg-[#F3F8F5]">
        {rows}
      </ul>
    </WeatherFeatureRow>
  );
}

function WeatherAdvice({ adviceToken, fallback }) {
  const noticeId = useId();
  const insight = useMimoruInsight({ kind: "weather_advice", weather_advice_token: adviceToken }, Boolean(adviceToken));
  const waiting = insight.loading && !insight.data?.advice;
  const advice = waiting
    ? "過ごし方を考え中…"
    : insight.data?.advice || fallback || "過ごし方のヒントを用意できなかったよ。";

  return (
    <div className="rounded-xl bg-[#F3F8F5] px-3.5 py-3 text-[#24473B]">
      <p className="text-sm leading-6" aria-live="polite">{advice}</p>
      {!waiting && insight.code === "ai_consent_required" && (
        <div className="mt-2 text-xs leading-5 text-slate-600">
          <p id={noticeId}>{FORECAST_AI_NOTICE}</p>
          <button type="button" aria-describedby={noticeId} disabled={insight.consentSaving} onClick={insight.acceptConsent}
            className="min-h-10 font-bold text-[#2F816E] underline underline-offset-4">ミモルのAIアドバイスを読む</button>
        </div>
      )}
      {insight.forecastOnly && insight.data && (
        <details className="mt-1 text-xs leading-6 text-slate-600">
          <summary className="w-fit cursor-pointer">AI解説の設定</summary>
          <button type="button" onClick={insight.revokeForecastConsent} disabled={insight.consentSaving}
            className="min-h-10 font-bold text-[#2F816E] underline underline-offset-4">予報のAI解説をオフにする</button>
        </details>
      )}
      {insight.consentError && <p className="mt-1 text-xs text-slate-600" role="status">{insight.consentError}</p>}
    </div>
  );
}

function WeatherAdviceDisclosure({ id, adviceToken, fallback }) {
  const [opened, setOpened] = useState(false);
  return (
    <details id={id} tabIndex={id ? -1 : undefined} className="group/advice rounded-b-[20px] border-t border-[#E3EDE6]"
      onToggle={event => {
        if (event.target === event.currentTarget) setOpened(event.currentTarget.open);
      }}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-b-[20px] px-3.5 py-2 text-sm font-bold text-[#24473B] hover:bg-[#F3F8F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden">
        <GuideBotAvatar className="h-7 w-7 shrink-0" />
        ミモルのアドバイス
        <IconChevron className="ml-auto h-4 w-4 shrink-0 group-open/advice:rotate-90" />
      </summary>
      <div className="px-3 pb-3">
        {opened && <WeatherAdvice key={adviceToken} adviceToken={adviceToken} fallback={fallback} />}
      </div>
    </details>
  );
}

export default function ForecastEnvironment({ presentation, forecast, coarse, coreCode, adviceToken, id, className = "" }) {
  const { featured, additional, factorRows } = presentation;
  const warnings = featured.filter(caution => caution.urgent);
  const lead = featured[0] || additional[0];
  const pressure = buildPressureForecastPresentation(forecast, { coarse });
  const hasRows = pressure.state === "attention" || pressure.windows.length > 0 || factorRows.length > 0;
  const fallback = buildWeatherAdvice({ pressure, caution: lead, coreCode });
  const hasAdvice = Boolean(adviceToken || fallback);
  const sectionId = hasAdvice ? undefined : id;
  return (
    <section id={sectionId} tabIndex={sectionId ? -1 : undefined} aria-labelledby="forecast-environment-title" className={className}>
      <div className="rounded-[20px] bg-white ring-1 ring-[#DEEAE2]">
        <h3 id="forecast-environment-title" className="px-3.5 pb-1 pt-3.5 text-sm font-black text-slate-900">天気の特徴</h3>
        <div className="p-2">
          {warnings.length > 0 && (
            <div className="space-y-2.5 px-1.5 pb-2">
              {warnings.map(caution => <EnvironmentWarning key={caution.key} caution={caution} />)}
            </div>
          )}
          {hasRows ? (
            <ul role="list" className="divide-y divide-[#E3EDE6]">
              <PressureFeatureRows state={pressure.state} windows={pressure.windows} />
              {factorRows.map(factor => <EnvironmentFactorRow key={factor.key} factor={factor} />)}
            </ul>
          ) : !warnings.length && <p className="px-1.5 pb-2 text-xs leading-5 text-slate-600">
            {pressure.state === "unavailable" ? "天気の詳しい情報はまだありません。" : "目立つ気象の変化はなさそうです。"}
          </p>}
        </div>
        {hasAdvice && <WeatherAdviceDisclosure id={id} adviceToken={adviceToken} fallback={fallback} />}
      </div>
    </section>
  );
}
