import { WeatherIcon } from "@/components/illust/icons/weather";
import { buildPressureForecastPresentation } from "@/lib/radar_v1/pressureForecastPresentation";

function PressureRows({ windows }) {
  return (
    <ul className="space-y-1.5">
      {windows.map(({ direction, time, label }) => (
        <li key={direction} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-inset ring-black/5">
          <span className="flex items-center gap-2 font-bold">
            <WeatherIcon triggerKey={`pressure_${direction}`} className="h-5 w-5" />{label}
          </span>
          <span className="font-bold tabular-nums text-slate-700">{time}</span>
        </li>
      ))}
    </ul>
  );
}

export default function ForecastPressureDetails({ forecast, coarse, compact = false }) {
  const { state, windows } = buildPressureForecastPresentation(forecast, { coarse });
  if (state === "unavailable") return null;

  return (
    <div className="mt-2 space-y-2 text-sm text-slate-700">
      {state === "calm" ? <>
        <p className="text-center text-xs">気圧による体調への影響は小さい見込みです。</p>
        {!compact && windows.length > 0 && (
          <details className="rounded-xl bg-white/50 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-semibold">気圧の推移を見る</summary>
            <p className="mb-2 mt-1.5">この日の中で変化が比較的大きい時間帯です。</p>
            <PressureRows windows={windows} />
          </details>
        )}
      </> : <>
        <p className="text-xs font-bold">気圧の変化に注意したい時間帯</p>
        {windows.length > 0 ? <PressureRows windows={windows} />
          : <p className="text-xs">詳しい時間帯は、予報データがそろうと表示します。</p>}
      </>}
    </div>
  );
}
