import { forecastDisplayPoints, formatWeatherInfluenceTime } from "./forecastPresentation.js";
import { forecastSignalFromScoreV2 } from "./personalizeForecastV2.js";

function peakTime({ start, end }, coarse) {
  const precise = formatWeatherInfluenceTime(start, end);
  if (!precise) return "";
  if (!coarse) return precise.includes("翌") ? "前日" + precise.replace("翌", "") : precise;
  const slice = time => ["未明", "午前", "午後", "夜"][Math.floor(Number(time.split(":")[0]) / 6) % 4];
  const from = slice(start);
  const to = slice(end);
  if (precise.includes("翌")) return `前日${from}〜${to}`;
  return from === to ? from : `${from}〜${to}`;
}

export function buildPressureForecastPresentation(forecast, { coarse = false } = {}) {
  if (!forecast || forecast.vendor_meta?.pressure_available === false) {
    return { state: "unavailable", windows: [] };
  }

  const pointCount = forecast.vendor_meta?.point_count;
  const useBroadTimes = Number.isFinite(pointCount) ? pointCount > 1 && pointCount <= 5 : coarse;
  const attention = Number(forecast.signal) > 0;
  const stored = forecast.vendor_meta?.pressure_windows;
  const explicitDirection = ["up", "down"].includes(forecast.pressure_direction)
    ? forecast.pressure_direction
    : forecast.main_trigger === "pressure" ? forecast.trigger_dir : null;
  const legacy = attention && explicitDirection && forecast.peak_start && forecast.peak_end
    ? [{ direction: explicitDirection, load: 1, peak: { start: forecast.peak_start, end: forecast.peak_end } }]
    : [];
  const entries = Array.isArray(stored) && stored.length ? stored : legacy;
  const windows = entries.flatMap(({ direction, load, peak }) => {
    if (!["up", "down"].includes(direction) || !peak) return [];
    const time = peakTime(peak, useBroadTimes);
    const score = forecastDisplayPoints(Number.isFinite(load) ? load * 10 : null);
    const qualifies = attention ? forecastSignalFromScoreV2((score ?? 0) / 10) > 0 : score >= 12;
    if (!time || !qualifies) return [];
    return [{ direction, time, score, label: direction === "up" ? "気圧上昇" : "気圧低下" }];
  }).sort((a, b) => b.score - a.score);
  return { state: attention ? "attention" : "calm", windows };
}
