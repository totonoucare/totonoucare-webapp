import assert from "node:assert/strict";
import test from "node:test";
import { createScenarioRunner, scenarios } from "./helpers/forecast-scenarios.mjs";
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
});

test("today's check-in selects food and points from different reported concerns for both forecast dates", () => {
  const { forecast } = runner.run(scenarios[3][1], 1);
  const checkIn = normalizeCheckIn({ symptoms: ["neck_shoulder", "neck_tight", "digestion_loose_stool"], moods: ["anxious"] });
  const neutral = normalizeCheckIn({ symptoms: ["none"], moods: [] });
  const moodOnly = normalizeCheckIn({ symptoms: ["none"], moods: ["anxious"] });
  assert.deepEqual(checkIn.symptoms, ["digestion_loose_stool", "neck_tight"]);
  assert.equal(normalizeCheckIn({ symptoms: ["mood"], moods: [] }), null);
  assert.equal(normalizeCheckIn({ symptoms: ["none"], moods: ["unknown"] }), null);
  assert.equal(normalizeCheckIn({ symptoms: ["none"], moods: ["steady", "low"] }), null);

  for (const mode of ["today", "tomorrow"]) {
    const actual = resolveDisplayedCarePlan({ forecast, mode, checkIn });
    const steady = resolveDisplayedCarePlan({ forecast, mode, symptomFocus: "headache", checkIn: neutral });
    const moodCare = resolveDisplayedCarePlan({ forecast, mode, checkIn: moodOnly });
    assert.equal(actual.care_theme.symptom_focus, "neck_shoulder");
    assert.equal(actual.tomorrow_food_context.care_theme.symptom_focus, "digestion");
    assert.match(actual.tomorrow_food_context.care_theme.selection_reason, /便がゆるい/);
    assert.ok(actual.tomorrow_food_context.care_theme.score_evidence.some(entry => entry.key === "check_in"));
    assert.ok(actual.night_tsubo_set.points.length);
    assert.notDeepEqual(actual.night_tsubo_set.points.map(point => point.code), steady.night_tsubo_set.points.map(point => point.code));
    assert.equal(steady.care_theme.symptom_focus, null);
    assert.equal(moodCare.care_theme.symptom_focus, "mood");
    assert.notDeepEqual(actual.tomorrow_food_context.action_cards, steady.tomorrow_food_context.action_cards);
  }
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
