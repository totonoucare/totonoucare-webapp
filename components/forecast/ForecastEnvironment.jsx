import { IconAttention } from "@/components/illust/icons/app";
import { WeatherIcon } from "@/components/illust/icons/weather";

function formatRange(min, max) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return "";
  const from = Math.round(min * 10) / 10;
  const to = Math.round(max * 10) / 10;
  return from === to ? `${from}℃` : `${from}〜${to}℃`;
}

function PeriodMetrics({ period }) {
  const temperature = formatRange(period?.temp_min_c, period?.temp_max_c);
  const dew = formatRange(period?.dew_min_c, period?.dew_max_c);
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-600">
      {period && <span className="font-bold">{period.full_day ? "一日を通して" : period.time}</span>}
      {temperature && <span>外気温 {temperature}</span>}
      {dew && <span>露点 {dew}</span>}
    </div>
  );
}

function EnvironmentCard({ caution }) {
  const { urgent, lead, otherPeriods, name, label, detail, personalAdvice, factors } = caution;
  return (
    <article className={`space-y-2 rounded-[20px] px-4 py-3.5 ring-1 ${urgent ? "bg-[#FFF3E9] text-[#714624] ring-[#EBD1B9]" : "bg-[#F3F8F5] text-[#24473B] ring-[#DEEAE2]"}`}>
      <h4 className="flex items-center gap-2 text-sm font-black">
        {urgent ? <IconAttention className="h-5 w-5 shrink-0" />
          : factors?.map(factor => <WeatherIcon key={factor} triggerKey={factor} className="h-5 w-5 shrink-0" />)}
        {name || label}
      </h4>
      {lead && <PeriodMetrics period={lead} />}
      <p className="text-sm leading-6">{detail}</p>
      {personalAdvice && <p className="border-t border-current/10 pt-2 text-xs leading-5">{personalAdvice}</p>}
      {otherPeriods.length > 0 && (
        <details className="border-t border-current/10 pt-2 text-xs">
          <summary className="cursor-pointer font-bold">ほかの時間帯</summary>
          <ul className="mt-2 space-y-3">
            {otherPeriods.map((period, index) => <li key={index}>
              <PeriodMetrics period={period} />
              <p className="mt-1 leading-5">{period.advice}</p>
            </li>)}
          </ul>
        </details>
      )}
    </article>
  );
}

export default function ForecastEnvironment({ presentation, className = "" }) {
  const { featured, additional } = presentation;
  if (!featured.length && !additional.length) return null;
  return (
    <section aria-labelledby="forecast-environment-title" className={`space-y-3 ${className}`}>
      <div>
        <h3 id="forecast-environment-title" className="text-base font-black text-slate-900">気温と空気の湿り具合</h3>
        <p className="mt-1 text-xs leading-5 text-slate-600">屋外の気温と露点から、暑さや冷え、湿気や乾燥への備えを見ます。</p>
      </div>
      {featured.map(caution => <EnvironmentCard key={caution.key} caution={caution} />)}
      {additional.length > 0 && (
        <details className="rounded-[18px] bg-white px-3 py-2.5 text-sm ring-1 ring-[#DEEAE2]">
          <summary className="cursor-pointer font-bold text-[#31594D]">{featured.length ? "ほかの天気の影響" : "詳しい時間帯と過ごし方"}<span className="ml-2 text-xs font-normal">{additional.map(entry => entry.name || entry.label).join("・")}</span></summary>
          <div className="mt-3 space-y-3">
            {additional.map(caution => <EnvironmentCard key={caution.key} caution={caution} />)}
          </div>
        </details>
      )}
    </section>
  );
}
