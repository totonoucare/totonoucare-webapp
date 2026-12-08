import { fetchMetnoLocationForecast } from "./metnoClient";
import { hasPressureInterval, normalizeMetnoForTargetDate } from "./metnoNormalize";
import { buildWeatherStressV2 } from "./weatherStressV2";
import { buildRiskContext } from "./buildRiskContext";

export function withinForecastHorizon(date, today) {
  const days = (Date.parse(date) - Date.parse(today)) / 86400000;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(days) && days >= 0 && days <= 9;
}

export async function buildOutlook({ targetDate, location, profile, checkInFeedback, loadWeather = fetchMetnoLocationForecast }) {
  const { data } = await loadWeather({ lat: Number(location.lat), lon: Number(location.lon) });
  const normalized = normalizeMetnoForTargetDate({ metnoJson: data, targetDate, includePreviousNightBridge: true });
  if (!normalized.points.length) throw new Error("この日の気象予報はまだ届いていません。");
  const weatherStress = buildWeatherStressV2(normalized);
  const risk = buildRiskContext({ profile, weatherStress, forecastModelVersion: "v2", checkInFeedback });
  return {
    ...risk.target, ...risk.summary, target_date: targetDate,
    computed: { radar_plan_meta: { risk_context: risk } },
    vendor_meta: {
      pressure_available: hasPressureInterval(normalized), available_dates: normalized.availableDates,
      point_count: normalized.points.length,
      pressure_windows: risk.meta.personalized_meta.score_trace.directional_loads,
    },
  };
}
