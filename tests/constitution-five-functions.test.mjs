import test from "node:test";
import assert from "node:assert/strict";
import { createScenarioRunner } from "./helpers/forecast-scenarios.mjs";

const { load } = await createScenarioRunner();
const { getQuestions, QUESTIONS_V2_BASE, pruneCheckAnswers } = await load("lib/diagnosis/v2/questions.js");
const { CARE_QUESTIONS } = await load("lib/diagnosis/v2/careQuestions.js");
const { validateDiagnosisAnswers } = await load("lib/diagnosis/v2/validateAnswers.js");
const { scoreDiagnosis } = await load("lib/diagnosis/v2/scoring.js");
const { buildConstitutionPlan } = await load("lib/diagnosis/v2/constitutionPlan.js");
const { buildResultCareExample, buildResultPlanFood } = await load("lib/diagnosis/v2/resultCareExample.js");

function fixture(symptoms, changes = {}) {
  const raw = {
    ...Object.fromEntries(QUESTIONS_V2_BASE.map(q => [q.key, "rare"])),
    fatigue_easy: "often", postmeal_burden: "often", movement_response: "varies",
    env_vectors: ["none"], reaction_tiebreak: "brake",
    recent_symptoms: symptoms, ...changes,
  };
  const result = validateDiagnosisAnswers(raw);
  assert.ok(result.ok, result.error);
  return result.answers;
}
function result(answers) {
  const computed = scoreDiagnosis(answers);
  const plan = buildConstitutionPlan(answers, computed);
  const input = { answers, computed, plan, symptomKey: computed.symptom_focus };
  return { computed, plan, care: buildResultCareExample(input), food: buildResultPlanFood(input) };
}

test("14 fixed questions, no more than one context and a hard limit of 21 even on ties", () => {
  assert.equal(QUESTIONS_V2_BASE.length, 14);
  const full = fixture(["digestion_bloating"], {
    ...Object.fromEntries(QUESTIONS_V2_BASE.map(q => [q.key, "sometimes"])),
    blood_deficiency_clues: ["none"], blood_stasis_clues: ["none"], fluid_deficiency_clues: ["none"],
    digestive_scene: "tension",
  });
  assert.equal(getQuestions(full).length, 21);
  assert.equal(getQuestions(full).at(-1).id, "F1");
  assert.equal(full.digestive_scene, undefined);
  for (let mask = 0; mask < 2 ** 14; mask++) {
    const answers = { ...full, ...Object.fromEntries(QUESTIONS_V2_BASE.map((q, i) =>
      [q.key, mask & (1 << i) ? "often" : "never"])) };
    const qs = getQuestions(answers);
    assert.ok(qs.length >= 15 && qs.length <= 21);
    assert.ok(qs.filter(q => q.block === "CONTEXT").length <= 1);
  }
});

test("all context choices use catalog actions and preserve material, core, forecast inputs and targets", () => {
  for (const q of CARE_QUESTIONS) {
    const old = fixture([q.symptoms[0]]);
    assert.equal(getQuestions(old).at(-1).key, q.key);
    const baseline = result(old);
    const actions = new Set();
    for (const option of q.options) {
      const updated = fixture(old.recent_symptoms, { [q.key]: option.value });
      assert.equal(updated[q.key], option.value);
      const { plan, care, food, computed } = result(updated);
      assert.deepEqual(computed, baseline.computed);
      assert.deepEqual(plan.targetScores, baseline.plan.targetScores);
      if (option.value === "unsure") {
        assert.deepEqual(plan.reading, baseline.plan.reading);
        continue;
      }
      assert.equal(plan.reading.evidence, option.label);
      assert.equal(care.selection_basis.care_scene, option.label);
      assert.equal(care.id, plan.reading.movement);
      assert.equal(care.check_prompt, plan.reading.check);
      assert.ok(care.care_method && care.image.src && food?.meal_example);
      actions.add(care.id);
    }
    assert.equal(actions.size, q.options.length - 1);
  }
});

test("order, backtracking, unknown options and pre-update clients", () => {
  const recent = ["sleep_onset", "digestion_bloating"];
  const initial = fixture(recent, { digestive_scene: "tension", bedtime_scene: "thoughts" });
  assert.equal(initial.bedtime_scene, undefined);
  assert.deepEqual(initial, fixture([...recent].reverse(), { digestive_scene: "tension" }));
  assert.deepEqual(result(initial).plan.reading.names, ["肝", "脾"]);
  assert.equal(result(initial).plan.reading.symptom, "digestion");
  assert.deepEqual(result({ ...initial, digestive_scene: "meal" }).plan.reading.names, ["脾"]);
  assert.equal(validateDiagnosisAnswers({ ...initial, digestive_scene: "bogus" }).ok, false);
  const next = pruneCheckAnswers({ ...initial, recent_symptoms: ["sleep_onset"] });
  assert.equal(next.digestive_scene, undefined);
  assert.equal(getQuestions(next).at(-1).key, "bedtime_scene");
  assert.equal(validateDiagnosisAnswers(next).ok, true);
  assert.equal(getQuestions(fixture(["none"])).at(-1).id, "F1");
  assert.equal(result(fixture(["none"])).plan.reading, null);
  assert.deepEqual(result(fixture(["neck_tight"], { shoulder_scene: "hands" })).plan.reading.names, []);
});

test("fatigue reuses movement response and only describes reported experiences", () => {
  const answers = fixture(["fatigue_after_rest"], { movement_response: "easier" });
  assert.equal(getQuestions(answers).at(-1).id, "F1");
  assert.equal(result(answers).care.id, "line-kidney-bl-toe-lift");
  const mixed = fixture(["fatigue_after_rest", "sleep_onset"], { movement_response: "easier", bedtime_scene: "unsure" });
  assert.equal(result(mixed).care.id, "line-kidney-bl-toe-lift");
  assert.equal(result({ ...answers, movement_response: "more_tired" }).care.id, "line-spleen-st-abdominal-breath");
  assert.equal(result({ ...answers, movement_response: "varies" }).plan.reading.movement, undefined);
});
