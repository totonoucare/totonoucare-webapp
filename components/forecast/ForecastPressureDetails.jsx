import { WeatherIcon } from "@/components/illust/icons/weather";
import { buildPressureForecastPresentation } from "@/lib/radar_v1/pressureForecastPresentation";
import { buildWeatherGuide, forecastPressureReason } from "@/lib/diagnosis/v2/weatherGuide";

function PressureRows({ windows, pressure }) {
  return (
    <ul className="space-y-2">
      {windows.map(({ direction, time, label }) => {
        const reason = forecastPressureReason(pressure, direction);
        return (
          <li key={direction} className="rounded-xl bg-white/85 px-3 py-2.5 ring-1 ring-inset ring-black/5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="flex items-center gap-2 font-bold">
                <WeatherIcon triggerKey={`pressure_${direction}`} className="h-5 w-5" />{label}
              </span>
              <span className="font-bold tabular-nums text-slate-700">{time}</span>
            </div>
            {reason && <p className="mt-2 text-[13px] leading-6 text-slate-700">{reason}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export default function ForecastPressureDetails({ forecast, constitution, coarse, compact = false }) {
  const { state, windows } = buildPressureForecastPresentation(forecast, { coarse });
  if (state === "unavailable") return null;
  const pressure = state === "attention" && constitution?.core_code
    ? buildWeatherGuide({ computed: constitution }).pressure
    : null;

  return (
    <div className="mt-2 space-y-2 text-sm text-slate-700">
      {!compact && <h3 className="flex items-center gap-2 text-sm font-black">
        <WeatherIcon triggerKey="pressure_shift" className="h-5 w-5" />気圧の変化
      </h3>}
      {state === "calm" ? <>
        <p className="text-xs">気圧による体への影響は小さい見込みです。</p>
        {!compact && windows.length > 0 && (
          <details className="rounded-xl bg-white/50 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-semibold">気圧の推移を見る</summary>
            <p className="mb-2 mt-1.5">この日の中で変化が比較的大きい時間帯です。</p>
            <PressureRows windows={windows} />
          </details>
        )}
      </> : <>
        <p className="text-xs font-bold">{compact ? "気圧の変化に気をつけたい時間帯" : "体への影響に気をつけたい時間帯"}</p>
        {windows.length > 0 ? <PressureRows windows={windows} pressure={pressure} />
          : <p className="text-xs">詳しい時間帯は、予報データがそろうと表示します。</p>}
      </>}
    </div>
  );
}
