export const MIN_CHECK_IN_DAYS = 14;
export const CHECK_IN_LOOKBACK_DAYS = 56;

const GROUPS = {
  pressure: ["pressure_shift"],
  temperature: ["temperature_shift", "cold", "heat"],
  moisture: ["moisture_shift", "damp", "dry"],
};
const KEYS = Object.values(GROUPS).flat();
const GROUP_KEYS = Object.values(GROUPS);
const HOUR = 60 * 60 * 1000;

export function checkInWeatherTimeline(timeline) {
  return (timeline || []).map(row => ({
    ts: row.ts,
    ...Object.fromEntries(KEYS.map(key => [key, row[key === "temperature_shift" ? "temp_shift" : key]])),
  }));
}

export function sampleCheckInWeather(timeline, observedAt) {
  if (!Array.isArray(timeline)) return null;
  const now = observedAt.getTime();
  const rows = timeline.filter(row => {
    const age = now - Date.parse(row.ts);
    return age >= 0 && age <= 4 * HOUR && KEYS.every(key => Number.isFinite(row[key]));
  });
  if (rows.length < 3 || !rows.some(row => now - Date.parse(row.ts) <= 1.5 * HOUR)) return null;

  const hourJst = new Date(now + 9 * HOUR).getUTCHours();
  return {
    period: Math.floor(hourJst / 6),
    loads: Object.fromEntries(KEYS.map(key => [key, Math.max(...rows.map(row => row[key]))])),
  };
}

function sampleIsUsable(sample) {
  return Number.isInteger(sample?.period) && sample.period >= 0 && sample.period <= 3
    && KEYS.every(key => Number.isFinite(sample.loads?.[key]) && sample.loads[key] >= 0 && sample.loads[key] <= 1);
}

function comparisonStrata(entries, key) {
  const strata = new Map();
  for (const { weather_sample: { loads, period }, symptoms } of entries) {
    const otherExposure = GROUP_KEYS.map(group =>
      Math.max(0, ...group.filter(channel => channel !== key).map(channel => loads[channel]))
    );
    const stratum = [period, ...otherExposure.map(load => load < 0.24 ? 0 : load < 0.5 ? 1 : 2)].join(":");
    const counts = strata.get(stratum) || { quiet: 0, active: 0, quietWithSymptoms: 0, activeWithSymptoms: 0 };
    const hasSymptoms = !symptoms.includes("none");
    if (loads[key] <= 0.18) {
      counts.quiet += 1;
      if (hasSymptoms) counts.quietWithSymptoms += 1;
    } else if (loads[key] >= 0.4) {
      counts.active += 1;
      if (hasSymptoms) counts.activeWithSymptoms += 1;
    }
    strata.set(stratum, counts);
  }
  return strata.values();
}

export function learnCheckInWeatherFeedback(entries, beforeDate) {
  const days = new Map();
  for (const entry of entries || []) {
    if (!entry.recorded_on || entry.recorded_on >= beforeDate || !sampleIsUsable(entry.weather_sample) || !entry.symptoms?.length) continue;
    days.set(entry.recorded_on, entry);
  }
  const weights = {};
  const usable = [...days.values()];
  if (usable.length < MIN_CHECK_IN_DAYS) return { observed_days: usable.length, weights };

  for (const key of KEYS) {
    let difference = 0;
    let totalWeight = 0;
    for (const counts of comparisonStrata(usable, key)) {
      const pairWeight = Math.min(counts.quiet, counts.active);
      if (!pairWeight) continue;
      const quietRatio = counts.quietWithSymptoms / counts.quiet;
      const activeRatio = counts.activeWithSymptoms / counts.active;
      difference += pairWeight * (activeRatio - quietRatio);
      totalWeight += pairWeight;
    }

    if (totalWeight < 4) continue;
    const delta = difference / totalWeight;
    if (Math.abs(delta) < 0.2) continue;
    const shrink = totalWeight / (totalWeight + 6);
    const adjusted = Math.round(Math.max(-0.08, Math.min(0.08, delta * shrink * 0.18)) * 1000) / 1000;
    if (adjusted) weights[key] = adjusted;
  }
  return { observed_days: usable.length, weights };
}
