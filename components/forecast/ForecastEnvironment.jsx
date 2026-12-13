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

function EnvironmentFactorRow({ factor }) {
  const { key, label, periods } = factor;
  const [first] = periods;
  const hasDetails = periods.length > 1
    || formatRange(first.temp_min_c, first.temp_max_c) || formatRange(first.dew_min_c, first.dew_max_c);
  const rowClass = "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2";
  const content = (
    <>
      <span className="flex flex-1 items-center gap-2 text-sm font-black">
        <WeatherIcon triggerKey={key} className="h-5 w-5 shrink-0" />
        {label}
      </span>
      <span className="text-xs font-semibold tabular-nums">
        {first.time}{periods.length > 1 && " ほか"}
      </span>
    </>
  );

  return (
    <li>
      {hasDetails ? (
        <details className="group/factor">
          <summary className={`${rowClass} cursor-pointer list-none rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden`}>
            {content}
            <IconChevron aria-hidden="true" className="h-3.5 w-3.5 shrink-0 group-open/factor:rotate-90" />
          </summary>
          <div className="space-y-2 px-3 pb-3">
            {periods.map((period, index) => <PeriodMetrics key={index} period={period} showTime={periods.length > 1} />)}
          </div>
        </details>
      ) : <div className={rowClass}>{content}</div>}
    </li>
  );
}

function WeatherAdvice({ adviceToken, pressure, caution, coreCode }) {
  const noticeId = useId();
  const insight = useMimoruInsight({ kind: "weather_advice", weather_advice_token: adviceToken }, Boolean(adviceToken));
  const waiting = insight.loading && !insight.data?.advice;
  const advice = waiting
    ? "過ごし方を考え中…"
    : insight.data?.advice || buildWeatherAdvice({ pressure, caution, coreCode });
  if (!advice) return null;

  return (
    <div className="flex items-start gap-2.5 text-[#24473B]">
      <GuideBotAvatar mood={waiting ? "thinking" : ""} className="h-9 w-9 shrink-0" />
      <div>
        <p className="mb-0.5 text-xs font-bold">ミモル</p>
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
    </div>
  );
}

export default function ForecastEnvironment({ presentation, forecast, coarse, coreCode, adviceToken, id, className = "" }) {
  const [opened, setOpened] = useState(false);
  const { featured, additional, factorRows } = presentation;
  const warnings = featured.filter(caution => caution.urgent);
  const lead = featured[0] || additional[0];
  const pressure = buildPressureForecastPresentation(forecast, { coarse });
  const pressureAttention = pressure.state === "attention";
  if (!id && !lead && !pressureAttention) return null;

  const badge = warnings[0] || (factorRows.length
    ? { name: factorRows.map(row => row.label).join("・"), factors: factorRows.map(row => row.key) }
    : pressureAttention ? { name: "気圧の変化", factors: ["pressure_shift"] } : null);
  return (
    <section aria-labelledby="forecast-environment-title" className={className}>
      <details id={id} tabIndex={id ? -1 : undefined} className="group rounded-[18px] bg-white ring-1 ring-[#DEEAE2]"
        onToggle={event => {
          if (event.target === event.currentTarget) setOpened(event.currentTarget.open);
        }}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[18px] px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span id="forecast-environment-title" className="block text-sm font-black text-slate-900">天気に合わせた過ごし方</span>
            {badge && (
              <span className={`mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold ${badge.urgent ? "text-[#875025]" : "text-[#31594D]"}`}>
                {badge.urgent ? <IconAttention className="h-4 w-4 shrink-0" />
                  : badge.factors?.map(factor => <WeatherIcon key={factor} triggerKey={factor} className="h-4 w-4 shrink-0" />)}
                {badge.name || badge.label}
              </span>
            )}
          </span>
          <IconChevron aria-hidden="true" className="h-4 w-4 shrink-0 text-[#31594D] group-open:rotate-90" />
        </summary>
        <div className="space-y-3 border-t border-[#E3EDE6] p-4">
          {warnings.map(caution => <EnvironmentWarning key={caution.key} caution={caution} />)}
          {opened && <WeatherAdvice key={adviceToken} adviceToken={adviceToken} pressure={pressure} caution={lead} coreCode={coreCode} />}
          {factorRows.length > 0 && (
            <ul aria-label="気温と空気の湿り具合" className="divide-y divide-[#DEEAE2] rounded-[18px] bg-[#F3F8F5] text-[#24473B] ring-1 ring-[#DEEAE2]">
              {factorRows.map(factor => <EnvironmentFactorRow key={factor.key} factor={factor} />)}
            </ul>
          )}
        </div>
      </details>
    </section>
  );
}
