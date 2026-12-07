// Persisted scores and notification thresholds use a 0–10 load scale.
export function stabilityPoints(load) {
  if (load == null || load === "" || !Number.isFinite(Number(load))) return null;
  return Math.round(100 - 10 * Math.max(0, Math.min(10, Number(load))));
}

// History stores daily and weekly load on the 0–100 scale. Preserve gaps
// and invert both ends of an aggregate range when presenting stability.
export function asStabilityChartPoint(point) {
  const invert = value => value == null ? null : Math.round((100 - value) * 10) / 10;
  return { ...point, forecast: invert(point.forecast),
    forecast_min: invert(point.forecast_max), forecast_max: invert(point.forecast_min) };
}
