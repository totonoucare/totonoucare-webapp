import test from "node:test";
import assert from "node:assert/strict";
import { buildWeatherStressV2 } from "../lib/radar_v1/weatherStressV2.js";
import { personalizeForecastV2, personalizePublicForecastV2 } from "../lib/radar_v1/personalizeForecastV2.js";
import { normalizeMetnoForTargetDate, hasPressureInterval } from "../lib/radar_v1/metnoNormalize.js";
import { forecastDisplayPoints } from "../lib/radar_v1/forecastPresentation.js";
import { buildPressureForecastPresentation } from "../lib/radar_v1/pressureForecastPresentation.js";
import { buildEnvironmentPresentation, buildWeatherAdvice, environmentPeriodLabel } from "../lib/radar_v1/environmentPresentation.js";
import { buildWeatherGuide, forecastPressureReason } from "../lib/diagnosis/v2/weatherGuide.js";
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

test("朝に低下して夜に上昇する日は両方の区間を保持し、日全体の負荷を補正する", () => {
  const p = Array.from({ length: 24 }, (_, h) => 1016 - Math.min(6, Math.max(0, h - 3)) + Math.min(6, Math.max(0, h - 15)));
  const result = forecast(weather(p));
  const [first, second] = result.meta.score_trace.directional_loads;
  assert.deepEqual([first.peak.start, first.peak.end], ["03:00", "09:00"]);
  assert.deepEqual([second.peak.start, second.peak.end], ["15:00", "21:00"]);
  assert.equal(forecastDisplayPoints(result.meta.score_trace.peak_pressure_score_0_10), points(forecast(falling)));
  assert.ok(points(result) > points(forecast(falling)));
  assert.ok(personalizePublicForecastV2({ weatherStress: weather(p) }).meta.score_trace.additional_pressure_score_0_10 > 0);
});

function overnightThenEvening(drop, rise) {
  return weather(Array.from({ length: 24 }, (_, hour) =>
    1017 - drop * Math.min(hour / 12, 1) + rise * Math.max(0, Math.min((hour - 17) / 3, 1))));
}

test("0〜12時の低下と17〜20時の上昇で最大51点の試算は56点になる", () => {
  const result = forecast(overnightThenEvening(7.8, 3.2), -1, -1);
  const view = buildPressureForecastPresentation({
    signal: result.signal, vendor_meta: { pressure_windows: result.meta.score_trace.directional_loads },
  });
  assert.deepEqual(view.windows.map(window => [window.time, window.score]), [["17〜20時", 51], ["0〜12時", 45]]);
  assert.equal(points(result), 56);
  assert.equal(result.signal, 1);
});

test("補正は弱い変動や重なる区間には適用せず、別々の強い変動でも10点まで", () => {
  const weak = forecast(overnightThenEvening(7.8, 1.3), -1, -1);
  assert.equal(weak.meta.score_trace.additional_pressure_score_0_10, 0);
  const nested = weather(Array.from({ length: 13 }, (_, h) =>
    h <= 5 ? 1005 + 1.5 * h : 1009.5 + 1.25 * (h - 6)));
  const overlap = forecast(nested, -1, -1);
  assert.ok(overlap.meta.score_trace.directional_loads.every(row => row.load >= 0.4));
  assert.equal(nested.pressure_windows_separated, false);
  assert.equal(overlap.meta.score_trace.additional_pressure_score_0_10, 0);
  assert.equal(forecast(overnightThenEvening(25, 22), -1, -1).meta.score_trace.additional_pressure_score_0_10, 1);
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
  assert.equal(view.featured[0].sensitivity, "cold");
});

test("気圧の注意がある日は、環境の注意がなくても方向・時間と体力に応じて案内する", () => {
  const pressure = buildPressureForecastPresentation({
    signal: 1, pressure_direction: "up", peak_start: "15:00", peak_end: "21:00",
  });
  assert.match(buildWeatherAdvice({ pressure, coreCode: "brake_batt_small" }), /上がる15〜21時.*座って/);
  assert.match(buildWeatherAdvice({ pressure, coreCode: "accel_batt_large" }), /上がる15〜21時.*別の時間/);
});

test("ほぼ一日の寒さと乾燥は、最後の一時間だけ寒い場合を一枚にまとめる", () => {
  const forecast = lastTemp => environmentWeather(hour => ({
    temp_c: hour === 23 ? lastTemp : 8 + hour / 10,
    dew_point_c: hour === 23 ? 8.5 : 5.5,
  }));
  const display = buildEnvironmentPresentation(forecast(9).environmental_cautions);
  assert.deepEqual([...display.featured, ...display.additional].map(caution => caution.key), ["cold_dry"]);
  const [caution] = display.featured;
  assert.equal(caution.lead.time, "00:00〜22:00");
  assert.equal(environmentPeriodLabel(caution.lead), "ほぼ一日");
  const pressure = buildPressureForecastPresentation({
    signal: 1, pressure_direction: "down", peak_start: "11:00", peak_end: "14:00",
  });
  assert.equal(buildWeatherAdvice({ pressure, caution }), buildWeatherAdvice({ pressure }));
  const colderNight = buildEnvironmentPresentation(forecast(4).environmental_cautions);
  assert.ok([...colderNight.featured, ...colderNight.additional].some(item => item.key === "cold"));
});

test("天気欄は寒さを終日につなぎ、午後からの乾燥を別の行に表示する", () => {
  const weather = environmentWeather(hour => ({
    temp_c: hour >= 15 ? 10 + (23 - hour) / 2 : 11.5 + hour / 4,
    dew_point_c: hour >= 15 ? 5.5 : 9,
  }));
  const view = buildEnvironmentPresentation(weather.environmental_cautions);
  assert.deepEqual(view.factorRows.map(row => [row.label, row.periods.map(period => period.time)]), [
    ["寒さ", ["一日を通して"]],
    ["乾燥", ["15時ごろから"]],
  ]);
  const [cold, dry] = view.factorRows;
  assert.equal(cold.periods[0].temp_min_c, 10);
  assert.equal(cold.periods[0].temp_max_c, 15);
  assert.equal(dry.periods[0].dew_max_c, 5.5);
  assert.ok([...view.featured, ...view.additional].some(caution => caution.key === "cold_dry"));
});

test("天気欄は目立つ3項目を選んで開始時刻順に並べる", () => {
  const weather = environmentWeather(hour => {
    if (hour < 3) return { temp_c: 12, dew_point_c: 10 };
    if (hour < 7) return { temp_c: 20, dew_point_c: 5 };
    if (hour < 11) return { temp_c: 22, dew_point_c: 17.2 };
    if (hour < 16) return { temp_c: 34, dew_point_c: 13 };
    return { temp_c: 23, dew_point_c: 10 };
  });
  assert.equal(weather.environmental_cautions.length, 4);
  const view = buildEnvironmentPresentation(weather.environmental_cautions);
  assert.deepEqual(view.factorRows.map(row => row.key), ["cold", "dry", "heat"]);
});

test("天気欄は複数の時間帯を保ち、6時間刻みの予報は大まかな時間帯で示す", () => {
  const cold = () => ({ temp_c: 12, dew_point_c: 10 });
  const gaps = environmentWeather(cold, [0, 1, 4, 5]);
  const [coldRow] = buildEnvironmentPresentation(gaps.environmental_cautions).factorRows;
  assert.deepEqual(coldRow.periods.map(period => period.time), ["0〜1時", "4〜5時"]);
  const remote = environmentWeather(hour => ({
    temp_c: 12, dew_point_c: hour >= 15 ? 5 : 10,
  }), [3, 9, 15, 21]);
  const view = buildEnvironmentPresentation(remote.environmental_cautions);
  assert.deepEqual(view.factorRows.map(row => [row.label, row.periods[0].time]), [
    ["寒さ", "一日を通して"], ["乾燥", "午後から"],
  ]);
});

test("朝の寒さと気圧低下は一つの案内にまとめ、安定の日は気圧の注意を出さない", () => {
  const coldMorning = environmentWeather(hour => ({
    temp_c: hour >= 6 && hour <= 9 ? 15 : 22, dew_point_c: 10,
  }));
  const { featured: [caution] } = buildEnvironmentPresentation(coldMorning.environmental_cautions);
  const forecastData = { pressure_direction: "down", peak_start: "10:00", peak_end: "13:00",
    vendor_meta: { pressure_windows: [{ direction: "down", load: 0.6, peak: { start: "10:00", end: "13:00" } }] } };
  const attention = buildPressureForecastPresentation({ ...forecastData, signal: 1 });
  const calm = buildPressureForecastPresentation({ ...forecastData, signal: 0 });
  const combined = buildWeatherAdvice({ pressure: attention, caution });
  assert.match(combined, /^朝に出かけるなら.*気圧が下がる10〜13時/);
  assert.equal(combined.split("。").length - 1, 2);
  assert.doesNotMatch(buildWeatherAdvice({ pressure: calm, caution }), /気圧|10〜13時/);
  const unavailable = buildPressureForecastPresentation({ vendor_meta: { pressure_available: false } });
  assert.equal(buildWeatherAdvice({ pressure: unavailable, caution }), buildWeatherAdvice({ pressure: calm, caution }));
  assert.match(buildWeatherAdvice({ pressure: unavailable }), /データがまだそろっていない/);
});

test("酷暑の注意は強い条件として扱い、平常時のミモルの案内を混ぜない", () => {
  const hot = environmentWeather(() => ({ temp_c: 40, dew_point_c: 10 }));
  const { featured: [caution] } = buildEnvironmentPresentation(hot.environmental_cautions);
  assert.equal(caution.urgent, true);
  assert.match(caution.detail, /40℃以上/);
  assert.equal(buildWeatherAdvice({ pressure: buildPressureForecastPresentation({ signal: 0 }), caution }), "");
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

test("天気相性と当日の予報は、体力と気圧の向きがどう響くかを同じ見立てで伝える", () => {
  const guide = buildWeatherGuide({
    computed: { core_code: "brake_batt_small", axes: { reaction_score: -0.8, reserve_score: -0.8 }, material_scores: { fluid_damp: 86 } },
    answers: { env_vectors: ["pressure_shift"] },
  });
  assert.match(guide.pressure.body, /体力が少なめ.*調子を保つ余裕.*上昇・低下のどちらでも/);
  assert.match(guide.pressure.directionNote, /締まる向き.*ブレーキ優位.*重だるさ/);
  assert.ok(!Object.hasOwn(guide.pressure, "answerNote"));
  assert.match(forecastPressureReason(guide.pressure, "up"), /締まる向き.*ブレーキ優位.*重だるさ/);
  assert.match(forecastPressureReason(guide.pressure, "down"), /体力が少なめ/);
  const accel = buildWeatherGuide({ computed: { axes: { reaction_score: .8 } } });
  assert.match(accel.pressure.directionNote, /広がる向き.*アクセル優位.*張り/);
  assert.match(forecastPressureReason(accel.pressure, "down"), /広がる向き.*アクセル優位.*張り/);
  const balanced = buildWeatherGuide({ computed: { axes: { reaction_score: .1 } } });
  assert.equal(balanced.pressure.directionNote, null);
  assert.equal(forecastPressureReason(null, "up"), null);
});

test("天気相性は寒暖と湿燥からそれぞれ最大一つを示し、当日の気温・露点評価には両側を使える", () => {
  const history = {
    core_code: "brake_batt_small",
    axes: { reaction_score: -.35, cold_score: .9, heat_score: .7 },
    material_scores: { qi_deficiency: 82, fluid_damp: 78, fluid_deficiency: 55 },
  };
  const guide = buildWeatherGuide({ computed: history });
  assert.deepEqual(guide.environment.map(row => row.key), ["cold", "damp"]);
  assert.deepEqual(guide.environmentKeys, ["cold", "heat", "damp", "dry"]);
  const heatAndDry = buildWeatherGuide({
    computed: { ...history, axes: { reaction_score: .35, cold_score: .2, heat_score: .95 },
      material_scores: { qi_stagnation: 78, fluid_deficiency: 90 } },
    answers: { env_vectors: ["dryness_up"] },
  });
  assert.deepEqual(heatAndDry.environment.map(row => row.key), ["heat", "dry"]);
  assert.deepEqual(buildWeatherGuide({ computed: { axes: { cold_score: .8, heat_score: .8 } } }).environment, []);
});

test("夕方まで動く目標には食後の反応と疲れの残り方に合う習慣を案内する", () => {
  const answers = { fatigue_easy: "often" };
  const meal = goalProjection({ ...answers, postmeal_burden: "often", movement_response: "more_tired" }, "fatigue_easy");
  assert.match(meal.habit.why, /食べたものを力に変える/);
  assert.match(meal.habit.practice, /午後|補食/);
  assert.doesNotMatch(meal.habit.practice, /歩く|休む/);
  const train = goalProjection({ ...answers, movement_response: "easier", recovery_lag: "rare" }, "fatigue_easy");
  assert.match(train.habit.practice, /5分.*その日と翌朝/);
  const recovery = goalProjection({ ...answers, movement_response: "easier", recovery_lag: "often" }, "fatigue_easy");
  assert.doesNotMatch(recovery.habit.practice, /歩く/);
  const stiff = goalProjection({ fixed_discomfort: "often" }, "fixed_discomfort");
  assert.match(stiff.habit.practice, /キーボード/);
});
