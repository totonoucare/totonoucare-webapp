import test from "node:test";
import assert from "node:assert/strict";
import { buildWeatherStressV2 } from "../lib/radar_v1/weatherStressV2.js";
import { personalizeForecastV2, personalizePublicForecastV2 } from "../lib/radar_v1/personalizeForecastV2.js";
import { normalizeMetnoForTargetDate, hasPressureInterval } from "../lib/radar_v1/metnoNormalize.js";
import { stabilityPoints, asStabilityChartPoint } from "../lib/radar_v1/stability.js";
import { goalProjection } from "../lib/diagnosis/v2/goals.js";

function weather(pressures, temp = 24, rh = 50, step = 1) {
  const start = Date.parse("2026-12-14T00:00:00+09:00");
  return buildWeatherStressV2({ points: pressures.map((p, index) => ({
    ts: new Date(start + index * step * 3600000).toISOString(),
    pressure_hpa: p, temp_c: temp, humidity_pct: rh,
  })) });
}
function forecast(weatherStress, reaction = 0, reserve = 0, feedback) {
  return personalizeForecastV2({ weatherStress, constitution: { axes: { reaction_score: reaction, reserve_score: reserve } },
    checkInFeedback: feedback });
}
const falling = weather([1015, 1014, 1013, 1012, 1011, 1010, 1009]);
const rising = weather([1009, 1010, 1011, 1012, 1013, 1014, 1015]);
const points = result => stabilityPoints(result.score_display_0_10);

test("気圧一定・32℃・湿度75％は安定、同じ時間帯の蒸し暑さは環境欄に残る", () => {
  const hot = weather(Array(24).fill(1012), 32, 75);
  for (const result of [forecast(hot, 1, -1), forecast(hot, -1, 1), personalizePublicForecastV2({ weatherStress: hot })]) {
    assert.equal(points(result), 100);
    assert.equal(result.signal, 0);
    assert.ok(result.environmental_cautions.some(item => item.key === "humid_heat" && item.label.includes("00:00〜23:00")));
  }
});

test("同じ変動で、ふだんの体力だけを変えると上昇・低下ともに差が出る", () => {
  for (const condition of [rising, falling]) {
    assert.ok(points(forecast(condition, 0, -1)) < points(forecast(condition, 0, 0)));
    assert.ok(points(forecast(condition, 0, 0)) < points(forecast(condition, 0, 1)));
  }
});

test("アクセル×低下とブレーキ×上昇は同じ最大10％、中間値は5％", () => {
  for (const [condition, axis] of [[falling, 1], [rising, -1]]) {
    for (const [reaction, multiplier] of [[axis, 1.1], [axis / 2, 1.05], [-axis, 1]]) {
      assert.equal(forecast(condition, reaction).meta.score_trace.directional_loads[0].multiplier, multiplier);
    }
  }
  assert.equal(points(forecast(falling, 1)), points(forecast(rising, -1)));
});

test("朝に低下して夜に上昇する日は両方の区間を保持し、最大負荷を採用する", () => {
  const p = Array.from({ length: 24 }, (_, h) => 1016 - Math.min(6, Math.max(0, h - 3)) + Math.min(6, Math.max(0, h - 15)));
  const result = forecast(weather(p));
  const [first, second] = result.meta.score_trace.directional_loads;
  assert.deepEqual([first.peak.start, first.peak.end], ["03:00", "09:00"]);
  assert.deepEqual([second.peak.start, second.peak.end], ["15:00", "21:00"]);
  assert.equal(points(result), points(forecast(falling)));
});

test("気温・露点への反応を記録しても気圧予報の数値は変わらない", () => {
  const baseline = forecast(falling);
  assert.equal(points(forecast(falling, 0, 0, { observed_days: 20, weights: { damp: 0.08 } })), points(baseline));
  assert.ok(points(forecast(falling, 0, 0, { observed_days: 20, weights: { pressure_shift: 0.08 } })) < points(baseline));
});

test("欠測の保持、6時間刻み、過去の範囲と目標値の換算", () => {
  const metnoJson = { properties: { timeseries: [{ time: "2026-12-14T00:00:00Z", data: { instant: { details: { air_pressure_at_sea_level: null } } } }] } };
  const normal = normalizeMetnoForTargetDate({ metnoJson, targetDate: "2026-12-14" });
  assert.equal(normal.points[0].pressure_hpa, null);
  assert.equal(hasPressureInterval(normal), false);
  const sparse = weather([1010, 1014, 1018], 24, 50, 6);
  assert.ok(sparse.meta.pressure.up_window_hours >= 6);
  assert.deepEqual(asStabilityChartPoint({ forecast: 40, forecast_min: 30, forecast_max: 70 }),
    { forecast: 60, forecast_min: 30, forecast_max: 70 });
  assert.equal(goalProjection({ body_heaviness: "often" }, "body_heaviness").nextLabel, "ときどきある");
});
