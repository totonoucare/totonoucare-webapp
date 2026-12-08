import test from "node:test";
import assert from "node:assert/strict";
import { buildWeatherStressV2 } from "../lib/radar_v1/weatherStressV2.js";
import { personalizeForecastV2, personalizePublicForecastV2 } from "../lib/radar_v1/personalizeForecastV2.js";
import { normalizeMetnoForTargetDate, hasPressureInterval } from "../lib/radar_v1/metnoNormalize.js";
import { forecastDisplayPoints } from "../lib/radar_v1/forecastPresentation.js";
import { buildPressureForecastPresentation } from "../lib/radar_v1/pressureForecastPresentation.js";
import { buildEnvironmentPresentation } from "../lib/radar_v1/environmentPresentation.js";
import { buildWeatherGuide } from "../lib/diagnosis/v2/weatherGuide.js";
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
const points = result => forecastDisplayPoints(result.score_display_0_10);

test("気圧一定・32℃・湿度75％は安定、同じ時間帯の蒸し暑さは環境欄に残る", () => {
  const hot = weather(Array(24).fill(1012), 32, 75);
  for (const result of [forecast(hot, 1, -1), forecast(hot, -1, 1), personalizePublicForecastV2({ weatherStress: hot })]) {
    assert.equal(points(result), 0);
    assert.equal(result.signal, 0);
    assert.ok(result.environmental_cautions.some(item => item.key === "humid_heat" && item.label.includes("00:00〜23:00")));
  }
});

test("同じ変動で、体力だけを変えると上昇・低下ともに差が出る", () => {
  for (const condition of [rising, falling]) {
    assert.ok(points(forecast(condition, 0, -1)) > points(forecast(condition, 0, 0)));
    assert.ok(points(forecast(condition, 0, 0)) > points(forecast(condition, 0, 1)));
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
  assert.ok(points(forecast(falling, 0, 0, { observed_days: 20, weights: { pressure_shift: 0.08 } })) > points(baseline));
});

test("欠測の保持、6時間刻み、過去の範囲と目標値の換算", () => {
  const metnoJson = { properties: { timeseries: [{ time: "2026-12-14T00:00:00Z", data: { instant: { details: { air_pressure_at_sea_level: null } } } }] } };
  const normal = normalizeMetnoForTargetDate({ metnoJson, targetDate: "2026-12-14" });
  assert.equal(normal.points[0].pressure_hpa, null);
  assert.equal(hasPressureInterval(normal), false);
  const sparse = weather([1010, 1014, 1018], 24, 50, 6);
  assert.ok(sparse.meta.pressure.up_window_hours >= 6);
  assert.equal(forecastDisplayPoints(4), 40);
  assert.equal(forecastDisplayPoints(7), 70);
  assert.equal(forecastDisplayPoints(null), null);
  assert.equal(goalProjection({ body_heaviness: "often" }, "body_heaviness").nextLabel, "ときどきある");
});

test("注意時間帯は気圧から判定し、小さな変動は安定扱いのまま", () => {
  const p = Array.from({ length: 24 }, (_, h) => 1016 - Math.min(6, Math.max(0, h - 3)) + Math.min(6, Math.max(0, h - 15)));
  const result = forecast(weather(p));
  const windows = result.meta.score_trace.directional_loads;
  const view = buildPressureForecastPresentation({ signal: result.signal, vendor_meta: { pressure_windows: windows } });
  assert.equal(view.state, "attention");
  assert.deepEqual(view.windows.map(row => row.label).sort(), ["気圧上昇", "気圧低下"]);
  assert.deepEqual(view.windows.map(row => row.time).sort(), ["15〜21時", "3〜9時"]);
  const calm = { signal: 0, vendor_meta: { pressure_windows: [{ direction: "up", load: .15, peak: { start: "06:00", end: "09:00" } }] } };
  assert.equal(buildPressureForecastPresentation(calm).state, "calm");
  assert.equal(buildPressureForecastPresentation(calm).windows[0].time, "6〜9時");
  assert.deepEqual(buildPressureForecastPresentation({ vendor_meta: { pressure_available: false } }),
    { state: "unavailable", windows: [] });
});

function environmentWeather(at, hours = Array.from({ length: 24 }, (_, hour) => hour)) {
  return buildWeatherStressV2({ points: hours.map(hour => ({
    ts: `2026-12-14T${String(hour).padStart(2, "0")}:00:00+09:00`,
    pressure_hpa: 1012, ...at(hour),
  })) });
}

test("環境案内は時間帯・気温・露点の組み合わせを使い、同時の注意を繰り返さない", () => {
  const mixed = environmentWeather(hour => {
    if (hour >= 5 && hour <= 8) return { temp_c: 17.5, dew_point_c: 17.2 };
    if (hour >= 17) return { temp_c: 12, dew_point_c: 9 };
    return { temp_c: 24, dew_point_c: 10 };
  });
  assert.deepEqual(mixed.environmental_cautions.map(item => item.key), ["cold_damp", "cold"]);
  const [morning, evening] = mixed.environmental_cautions;
  assert.equal(morning.periods[0].time, "05:00〜08:00");
  assert.equal(morning.periods[0].dew_min_c, 17.2);
  assert.match(morning.detail, /起床前後/);
  assert.doesNotMatch(morning.detail, /換気|風通し/);
  assert.equal(evening.periods[0].time, "17:00〜23:00");
  assert.match(evening.detail, /帰宅後や就寝前/);
  const dry = environmentWeather(() => ({ temp_c: 13, dew_point_c: 3 }));
  assert.equal(dry.environmental_cautions[0].key, "cold_dry");
  assert.equal(dry.environmental_cautions[0].periods[0].full_day, true);
  const view = buildEnvironmentPresentation(dry.environmental_cautions, {
    core_code: "brake_batt_small", axes: { cold_score: .8 },
  });
  assert.equal(view.featured[0].key, "cold_dry");
  assert.match(view.featured[0].personalAdvice, /冷え/);
});

test("欠測間をつながず、遠い日の環境案内は時間幅を粗く表示する", () => {
  const cold = () => ({ temp_c: 12, dew_point_c: 10 });
  const gaps = environmentWeather(cold, [3, 4, 8, 9]).environmental_cautions[0].periods;
  assert.deepEqual(gaps.map(period => period.time), ["03:00〜04:00", "08:00〜09:00"]);
  const remote = environmentWeather(cold, [3, 9, 15, 21]);
  assert.equal(remote.environmental_cautions[0].periods[0].time, "未明〜夜");
  const borderline = environmentWeather(() => ({ temp_c: 17.9, dew_point_c: 10 }), [9, 10]);
  assert.equal(buildEnvironmentPresentation(borderline.environmental_cautions).featured.length, 0);
  assert.equal(buildEnvironmentPresentation(borderline.environmental_cautions).additional.length, 1);
});

test("天気相性は気圧を独立して説明し、補正の小さい方向差を強調しない", () => {
  const guide = buildWeatherGuide({
    computed: { core_code: "brake_batt_small", axes: { reaction_score: -0.8, reserve_score: -0.8 }, material_scores: { fluid_damp: 86 } },
    answers: { env_vectors: ["pressure_shift"] },
  });
  assert.match(guide.pressure.body, /上昇・低下|両方向/);
  assert.match(guide.pressure.directionNote, /上昇時/);
  assert.match(guide.pressure.answerNote, /「気圧の変化」/);
  assert.ok(guide.environment.some(row => row.key === "damp"));
  assert.ok(guide.environment.every(row => !row.key.startsWith("pressure")));
  const balanced = buildWeatherGuide({ computed: { axes: { reaction_score: .1 } } });
  assert.equal(balanced.pressure.directionNote, null);
});
