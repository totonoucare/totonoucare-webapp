import { IconAttention, IconChevron } from "@/components/illust/icons/app";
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
  const cautions = [...featured, ...additional];
  const lead = cautions[0];
  if (!lead) return null;
  return (
    <section aria-labelledby="forecast-environment-title" className={className}>
      <details className="group rounded-[18px] bg-white ring-1 ring-[#DEEAE2]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[18px] px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span id="forecast-environment-title" className="block text-sm font-black text-slate-900">気温と空気の湿り具合</span>
            <span className={`mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold ${lead.urgent ? "text-[#875025]" : "text-[#31594D]"}`}>
              {lead.urgent ? <IconAttention className="h-4 w-4 shrink-0" />
                : lead.factors?.map(factor => <WeatherIcon key={factor} triggerKey={factor} className="h-4 w-4 shrink-0" />)}
              {lead.name || lead.label}
            </span>
          </span>
          <IconChevron aria-hidden="true" className="h-4 w-4 shrink-0 text-[#31594D] group-open:rotate-90" />
        </summary>
        <div className="space-y-3 border-t border-[#E3EDE6] p-4">
          <p className="text-xs leading-5 text-slate-600">屋外の気温と露点から、暑さや冷え、湿気や乾燥への備えを見ます。</p>
          {cautions.map(caution => <EnvironmentCard key={caution.key} caution={caution} />)}
        </div>
      </details>
    </section>
  );
}
