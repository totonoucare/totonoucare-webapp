import { ENVIRONMENT_CAUTION_LIMITS, ENVIRONMENT_COMBINATIONS, ENVIRONMENT_TIME_BANDS } from "./weatherStressV2.js";
import { formatWeatherInfluenceTime } from "./forecastPresentation.js";

const HOUR = 60;
const DAY = 24 * HOUR;
const BAND = 6 * HOUR;
export const MOST_OF_DAY_HOURS = 22;
const MOST_OF_DAY = MOST_OF_DAY_HOURS * HOUR;

const FACTORS = {
  cold: { label: "寒さ", field: "temp_min_c", direction: -1 },
  heat: { label: "暑さ", field: "temp_max_c", direction: 1 },
  damp: { label: "湿気", field: "dew_max_c", direction: 1 },
  dry: { label: "乾燥", field: "dew_min_c", direction: -1 },
};
const FACTORS_BY_COMBINATION = Object.fromEntries(Object.entries(ENVIRONMENT_COMBINATIONS)
  .map(([factors, key]) => [key, factors.split("+")]));

function clockMinute(label) {
  const match = label.match(/^(\d{1,2}):(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * HOUR + Number(match[2]);
}

function clockLabel(minutes) {
  return `${Math.floor(minutes / HOUR)}:${String(minutes % HOUR).padStart(2, "0")}`;
}

// Stored snapshots use hour labels or six-hour bands. The end here is exclusive.
function readPeriod(period) {
  const [from, to = from] = String(period.time || "").replace(/ごろ$/, "").split("〜");
  const firstBand = ENVIRONMENT_TIME_BANDS.indexOf(from);
  const lastBand = ENVIRONMENT_TIME_BANDS.indexOf(to);
  if (firstBand >= 0 && lastBand >= firstBand) {
    return { ...period, start: firstBand * BAND, end: (lastBand + 1) * BAND, cadence: BAND };
  }
  const start = clockMinute(from);
  const last = clockMinute(to);
  if (start !== null && last !== null && last >= start) {
    return { ...period, start, end: Math.min(DAY, last + HOUR), cadence: HOUR };
  }
  return period.full_day ? { ...period, start: 0, end: DAY, cadence: HOUR } : { ...period, start: Infinity };
}

function mergeBound(left, right, aggregate) {
  if (!Number.isFinite(left)) return right;
  if (!Number.isFinite(right)) return left;
  return aggregate(left, right);
}

function mergePeriods(periods) {
  const merged = [];
  for (const period of periods.map(readPeriod).sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (!last || period.cadence !== last.cadence || !(period.start <= last.end)) {
      merged.push(period);
      continue;
    }
    last.end = Math.max(last.end, period.end);
    last.temp_min_c = mergeBound(last.temp_min_c, period.temp_min_c, Math.min);
    last.temp_max_c = mergeBound(last.temp_max_c, period.temp_max_c, Math.max);
    last.dew_min_c = mergeBound(last.dew_min_c, period.dew_min_c, Math.min);
    last.dew_max_c = mergeBound(last.dew_max_c, period.dew_max_c, Math.max);
  }
  return merged;
}

function rowTime(period) {
  const { start, end, cadence, time } = period;
  if (!Number.isFinite(start)) return time;
  if (start === 0 && end === DAY) return "一日を通して";
  if (end - start >= MOST_OF_DAY) return "ほぼ一日";
  if (cadence === BAND) {
    const first = ENVIRONMENT_TIME_BANDS[start / BAND];
    const last = ENVIRONMENT_TIME_BANDS[end / BAND - 1];
    if (first === last) return `${first}ごろ`;
    return end === DAY ? `${first}から` : `${first}〜${last}`;
  }
  const from = clockLabel(start);
  const through = clockLabel(Math.max(start, end - cadence));
  const label = formatWeatherInfluenceTime(from, through);
  return end === DAY && end - start > cadence
    ? `${formatWeatherInfluenceTime(from, from)}から`
    : label;
}

export function buildEnvironmentFactorRows(cautions) {
  const regular = cautions.filter(caution => !["high", "critical"].includes(caution.level));
  const ranked = Object.entries(FACTORS).flatMap(([key, { label, field, direction }]) => {
    const periods = mergePeriods(regular
      .filter(caution => (caution.factors || FACTORS_BY_COMBINATION[caution.key] || [caution.key]).includes(key))
      .flatMap(caution => caution.periods?.length ? caution.periods : [{}]));
    if (!periods.length) return [];

    const duration = periods.reduce((sum, period) => sum + (Number.isFinite(period.start)
      ? (period.end - period.start) / HOUR : period.hours || 0), 0);
    const limit = ENVIRONMENT_CAUTION_LIMITS[key];
    const strength = Math.max(0, ...periods.map(period =>
      Number.isFinite(period[field]) ? direction * (period[field] - limit) : 0));
    const first = periods[0];
    return [{
      key, label,
      priority: strength + Math.min(24, duration) / 12,
      order: first.end - first.start >= MOST_OF_DAY ? -1 : first.start,
      periods: periods.map(period => ({ ...period, time: rowTime(period) })),
    }];
  });
  return ranked.sort((a, b) => b.priority - a.priority).slice(0, 3)
    .sort((a, b) => a.order - b.order || b.priority - a.priority);
}
