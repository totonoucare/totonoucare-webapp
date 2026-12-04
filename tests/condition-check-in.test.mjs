import assert from "node:assert/strict";
import test from "node:test";
import { createScenarioRunner, scenarios } from "./helpers/forecast-scenarios.mjs";
import { buildCheckInGreeting } from "../lib/condition/checkInGreeting.js";
import { getCareRecordLabels } from "../lib/condition/dailyCareInputs.js";
import { normalizeCheckIn, normalizeSymptoms } from "../lib/condition/symptoms.js";
import { checkInWeatherTimeline, learnCheckInWeatherFeedback, sampleCheckInWeather } from "../lib/condition/forecastFeedback.js";

const runner = await createScenarioRunner();
const { getQuestions } = await runner.load("lib/diagnosis/v2/questions.js");
const { scoreDiagnosis } = await runner.load("lib/diagnosis/v2/scoring.js");
const { buildResultFinding } = await runner.load("lib/diagnosis/v2/symptomInterpretation.js");
const { validateDiagnosisAnswers } = await runner.load("lib/diagnosis/v2/validateAnswers.js");
const { resolveDisplayedCarePlan } = await runner.load("app/radar/utils.js");
const { personalizeForecastV2 } = await runner.load("lib/radar_v1/personalizeForecastV2.js");

function quizFixture() {
  const answers = {
    ...runner.profiles[0].answer,
    body_heaviness: "often", postmeal_burden: "often",
    general_dryness: "often", dry_stool: "often", movement_response: "easier",
    fluid_deficiency_clues: ["none"],
  };
  for (const question of getQuestions(answers)) {
    if (question.type !== "symptom_groups") answers[question.key] ??= question.options[0].value;
  }
  return answers;
}

test("the revised check accepts multiple distinct findings and preserves previously saved answers", () => {
  const legacy = quizFixture();
  assert.equal(validateDiagnosisAnswers(legacy).ok, true);
  assert.ok(getQuestions(legacy).every(question => question.key !== "symptom_focus"));

  const updated = { ...legacy, recent_symptoms: ["swelling_evening", "headache_pulsing"] };
  const { answers } = validateDiagnosisAnswers(updated);
  assert.deepEqual(answers.recent_symptoms, ["headache_pulsing", "swelling_evening"]);
  assert.equal(answers.symptom_focus, undefined);
  assert.equal(normalizeSymptoms(["headache"]), null);
  assert.equal(normalizeSymptoms(["none", "swelling_evening"]), null);
  assert.equal(normalizeSymptoms(["swelling_evening", "swelling_evening"]), null);
  assert.deepEqual(validateDiagnosisAnswers({ ...updated, recent_symptoms: ["none"] }).answers.recent_symptoms, ["none"]);

  const calculated = scoreDiagnosis(answers);
  assert.deepEqual(calculated.material_scores, scoreDiagnosis(legacy).material_scores);
  assert.equal(buildResultFinding(answers, calculated).title, "むくみと乾きが同時に出る理由");
  assert.match(buildResultFinding(answers, calculated).evidence, /夕方に脚がむくむ/);
  assert.equal(buildResultFinding({ fatigue_easy: "often", recovery_lag: "often" }, calculated), null);
});

test("today's check-in selects food and points from the concerns reported today", () => {
  const { forecast } = runner.run(scenarios[3][1], 1);
  const checkIn = normalizeCheckIn({ symptoms: ["neck_shoulder", "neck_tight", "digestion_loose_stool"], moods: ["anxious"] });
  const neutral = normalizeCheckIn({ symptoms: ["none"], moods: [] });
  const moodOnly = normalizeCheckIn({ symptoms: ["none"], moods: ["anxious"] });
  assert.deepEqual(checkIn.symptoms, ["digestion_loose_stool", "neck_tight"]);
  assert.equal(normalizeCheckIn({ symptoms: ["mood"], moods: [] }), null);
  assert.equal(normalizeCheckIn({ symptoms: ["none"], moods: ["unknown"] }), null);
  assert.equal(normalizeCheckIn({ symptoms: ["none"], moods: ["steady", "low"] }), null);

  const actual = resolveDisplayedCarePlan({ forecast, mode: "today", checkIn });
  const steady = resolveDisplayedCarePlan({ forecast, mode: "today", symptomFocus: "headache", checkIn: neutral });
  const moodCare = resolveDisplayedCarePlan({ forecast, mode: "today", checkIn: moodOnly });
  assert.equal(actual.care_theme.symptom_focus, "neck_shoulder");
  assert.equal(actual.tomorrow_food_context.care_theme.symptom_focus, "digestion");
  assert.match(actual.tomorrow_food_context.care_theme.selection_reason, /便がゆるい/);
  assert.ok(actual.tomorrow_food_context.care_theme.score_evidence.some(entry => entry.key === "check_in"));
  assert.ok(actual.night_tsubo_set.points.length);
  assert.notDeepEqual(actual.night_tsubo_set.points.map(point => point.code), steady.night_tsubo_set.points.map(point => point.code));
  assert.equal(steady.care_theme.symptom_focus, null);
  assert.equal(moodCare.care_theme.symptom_focus, "mood");
  assert.notDeepEqual(actual.tomorrow_food_context.action_cards, steady.tomorrow_food_context.action_cards);
});

test("tomorrow's preparation uses tomorrow's forecast and constitution with or without a check-in", () => {
  const { forecast } = runner.run(scenarios[3][1], 1);
  const args = {
    forecast, mode: "tomorrow",
    storedCarePlan: { id: "fixture-plan", night_note: "古い案内", night_tsubo_set: { points: [{ code: "stale" }] } },
  };
  const unrecorded = resolveDisplayedCarePlan(args);
  const recorded = resolveDisplayedCarePlan({ ...args, symptomFocus: "headache",
    checkIn: { symptoms: ["neck_tight", "digestion_loose_stool"], moods: ["anxious"] } });
  assert.deepEqual(recorded, unrecorded);
  assert.equal(unrecorded.id, "fixture-plan");
  assert.equal(unrecorded.night_note, "");
  assert.equal(unrecorded.care_theme.symptom_focus, null);
  assert.equal(unrecorded.tomorrow_food_context.care_theme.symptom_focus, null);
  assert.ok(unrecorded.tomorrow_food_context.action_cards.length);
  assert.ok(unrecorded.night_tsubo_set.points.length);
  assert.ok(unrecorded.night_tsubo_set.points.every(point => point.code !== "stale"));
  const coldForecast = runner.run(scenarios[12][1], 1).forecast;
  assert.notEqual(resolveDisplayedCarePlan({ ...args, forecast: coldForecast }).care_theme.trigger_key,
    unrecorded.care_theme.trigger_key);
});

test("care cards cite selected symptoms and moods that contributed to the item", () => {
  const checkIn = normalizeCheckIn({
    symptoms: ["digestion_postmeal", "neck_tight", "headache_heavy"],
    moods: ["irritated", "calm"],
  });
  assert.deepEqual(getCareRecordLabels(checkIn, { symptom: "digestion", policies: [{ key: "sasaeru" }] }),
    ["胃腸の不調（食後に胃がもたれる）"]);
  assert.deepEqual(getCareRecordLabels(checkIn, { symptom: "neck_shoulder", policies: [{ key: "yurumeru" }] }),
    ["首・肩のこり（張ってつっぱる）", "気分（イライラ）"]);
  assert.deepEqual(getCareRecordLabels(checkIn, { policies: [{ key: "nagasu" }] }), ["頭痛（頭が重い）"]);
  assert.deepEqual(getCareRecordLabels({ symptoms: ["none"], moods: ["steady"] }, { policies: [{ key: "sasaeru" }] }), []);
});

test("Mimoru connects the selected forecast and actual yesterday record with today's check-in", () => {
  const groups = [{ detailLabel: "気圧低下", load: 0.58, peakStart: "17:00", peakEnd: "20:00" }];
  const yesterdayCheckIn = { symptoms: ["headache_tight"], moods: [] };
  const greeting = buildCheckInGreeting({ groups, signal: 1, yesterdayCheckIn });
  assert.equal(greeting.forecastNote, "今日は17〜20時に気圧が下がる見込みです。");
  assert.match(greeting.message, /昨日は「頭痛（ギュッと締め付けられる）」/);
  assert.deepEqual(buildCheckInGreeting({ groups, signal: 1, tomorrow: true, trial: true, yesterdayCheckIn, careReady: true }), {
    forecastNote: "東京のお試し予報では、明日は17〜20時に気圧が下がる見込みです。",
    message: "今夜できることと、明日の朝に取り入れやすいことを選びました。",
  });
  assert.equal(buildCheckInGreeting({ groups, tomorrow: true, yesterdayCheckIn }).message,
    "明日の予報と体質から、今夜と明朝のケアを選んでいます。");
  assert.match(buildCheckInGreeting({ yesterdayCheckIn: { symptoms: ["none"], moods: ["anxious"] } }).message, /気分は不安/);
  assert.deepEqual(buildCheckInGreeting({ groups: [{ load: 0 }], signal: 0 }), {
    forecastNote: "", message: "今の調子はいかがですか？",
  });
  assert.equal(buildCheckInGreeting({ groups, careReady: true }).message,
    "今日の記録と予報をもとに、今日のケアを選びました。");
});

test("weather matching excludes future hours and requires a contemporaneous series", () => {
  const { weather } = runner.run(scenarios[3][1], 1, "fatigue", false);
  const timeline = checkInWeatherTimeline(weather.timeline);
  const before = sampleCheckInWeather(timeline, new Date("2026-09-11T06:15:00+09:00"));
  const after = sampleCheckInWeather(timeline, new Date("2026-09-11T14:15:00+09:00"));
  assert.equal(before.loads.pressure_shift, 0);
  assert.ok(after.loads.pressure_shift >= 0.4);
  assert.equal(sampleCheckInWeather(timeline, new Date("2026-09-12T06:15:00+09:00")), null);
  assert.equal(sampleCheckInWeather(timeline, new Date("2026-09-11T00:15:00+09:00")), null);
});

test("four matched comparisons and fourteen eligible dates are needed before forecast scores change", () => {
  const beforeDate = "2026-09-20";
  const entries = Array.from({ length: 14 }, (_, index) => ({
    recorded_on: `2026-09-${String(index + 1).padStart(2, "0")}`,
    symptoms: [index >= 7 ? "headache" : "none"],
    weather_sample: {
      period: 2,
      loads: { pressure_shift: index >= 7 ? 0.75 : 0.04, temperature_shift: 0.1, cold: 0.31,
        heat: 0, moisture_shift: 0.12, damp: 0.02, dry: 0.08 },
    },
  }));
  assert.deepEqual(learnCheckInWeatherFeedback(entries.slice(1), beforeDate).weights, {});
  assert.deepEqual(learnCheckInWeatherFeedback(entries, "2026-09-14").weights, {});
  const separateTimes = entries.map((row,index) => index >= 7 ? { ...row, weather_sample: { ...row.weather_sample, period: 3 } } : row);
  assert.deepEqual(learnCheckInWeatherFeedback(separateTimes, beforeDate).weights, {});
  const allHealthy = entries.map(row => ({ ...row, symptoms: ["none"] }));
  assert.deepEqual(learnCheckInWeatherFeedback(allHealthy, beforeDate).weights, {});

  const feedback = learnCheckInWeatherFeedback(entries, beforeDate);
  assert.deepEqual(feedback.weights, { pressure_shift: 0.08 });
  const { weather } = runner.run(scenarios[3][1], 1, "fatigue", false);
  const constitution = runner.profiles[1].constitution;
  const before = personalizeForecastV2({ weatherStress: weather, constitution });
  const after = personalizeForecastV2({ weatherStress: weather, constitution, checkInFeedback: feedback });
  assert.ok(after.score_precise_0_10 > before.score_precise_0_10);
  assert.equal(after.active_peak_start, before.active_peak_start);
  assert.deepEqual(after.environmental_cautions, before.environmental_cautions);
});
