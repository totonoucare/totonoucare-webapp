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

test("same hedgehog scores, distinct explanations grounded in actual ingredients and movements", async () => {
  const { buildMimoruProfileContext } = await load("lib/mimoru/explanationContext.js");
  const { buildResultCareExplanationInput } = await load("lib/mimoru/careExplanationInput.js");
  const reasons = new Set();
  let previous;
  for (const scene of ["tension", "meal", "cold"]) {
    const answers = fixture(["digestion_bloating"], {
      recovery_lag: "often", body_heaviness: "often", cold_pattern: "often",
      qi_obstruction: "sometimes", stress_variability: "sometimes",
      movement_response: "more_tired", digestive_scene: scene,
    });
    const { computed, plan, care, food } = result(answers);
    assert.equal(computed.core_code, "brake_batt_small");
    if (previous) assert.deepEqual(computed, previous);
    previous = computed;
    assert.match(plan.typeNotes.reactionNote, /水分の滞り/);
    assert.match(plan.typeNotes.reserveNote, /気の不足/);
    assert.match(food.public_reason, /「脾」/);
    assert.match(care.short_reason, /「脾」/);
    assert.equal(food.linked_reason, true);
    assert.ok(food.selection_basis.evidence.some(row => row.matched_foods.some(item =>
      food.public_reason.includes(item.name) && item.functions.some(key => plan.reading.food.includes(key)))));
    reasons.add(food.public_reason);
    const context = buildMimoruProfileContext(computed, plan).constitution_plan;
    assert.deepEqual(context.reading.functions, scene === "tension" ? ["肝", "脾"] : ["脾"]);
    assert.deepEqual(context.reading.related_tendencies, plan.reading.materialLabels);
    assert.equal(context.selected_scene, plan.reading.evidence);
    assert.equal(buildResultCareExplanationInput(care).selection_evidence.movement_reason, care.short_reason);
    assert.ok(!JSON.stringify(context).includes("recent_symptoms"));
  }
  assert.equal(reasons.size, 3);
});

test("unrelated patterns, unknown scenes and physical-only answers never imply organ findings", async () => {
  const { explainMeal } = await load("lib/diagnosis/v2/careRationale.js");
  const answers = fixture(["neck_tight"], { shoulder_scene: "hands", stress_variability: "often", qi_obstruction: "often" });
  const { plan, care } = result(answers);
  assert.equal(plan.reading.names.length, 0);
  assert.deepEqual(plan.reading.materials, []);
  assert.doesNotMatch(care.short_reason, /「[肝心脾肺腎]」/);
  assert.match(plan.typeNotes.reactionNote, /アクセル/);
  const base = fixture(["digestion_bloating"], { digestive_scene: "cold" });
  assert.equal(explainMeal(result(base).plan.reading, [{ matched_foods: [{ name: "大根", functions: ["理気"] }] }]), null);
  const none = fixture(["none"]);
  assert.equal(result(none).plan.reading, null);
  const noStress = result(fixture(["digestion_bloating"], {
    digestive_scene: "tension", stress_variability: "never", qi_obstruction: "never",
  }));
  assert.ok(!noStress.plan.reading.materials.includes("qi_stagnation"));
  assert.doesNotMatch(noStress.plan.reading.text, /気の滞り/);
});

test("fatigue with eye strain is distinct from an explicit digestive trigger", () => {
  const visual = fixture(["fatigue_after_rest"], {
    postmeal_burden: "never", visual_depletion: "often", orthostatic_unsteadiness: "often",
    blood_deficiency_clues: ["none"], movement_response: "varies",
  });
  const { plan } = result(visual);
  assert.equal(plan.reading.scene, "fatigue.eyes");
  assert.deepEqual(plan.reading.materials, ["qi_deficiency", "blood_deficiency"]);
  assert.doesNotMatch(plan.reading.text, /お腹|食後/);
});

test("reaction and reserve meters use signed axes and never invent a missing measurement", async () => {
  const { typePositions } = await load("lib/diagnosis/v2/typeDisplay.js");
  assert.deepEqual(typePositions(null), { reaction: null, reserve: null });
  assert.deepEqual(typePositions({ reaction_score: 0, reserve_score: -1 }), { reaction: 50, reserve: 0 });
  assert.deepEqual(typePositions({ reaction_score: -0.36, reserve_score: 0.28 }), { reaction: 32, reserve: 64 });
  assert.deepEqual(typePositions({ yin_yang_score: -1, drive_score: 1 }), { reaction: 0, reserve: 100 });
  assert.deepEqual(typePositions({ reaction_score: 1.5, reserve_score: NaN }), { reaction: 100, reserve: null });
});

test("fatigue, heaviness and meal answers lead to one shared reading without changing the movement", () => {
  const { plan, care } = result(fixture(["fatigue_after_rest"], {
    body_heaviness: "often", recovery_lag: "often", movement_response: "more_tired",
  }));
  assert.equal(plan.reading.title, "疲れやすさと体の重さのつながり");
  assert.deepEqual(plan.reading.names, ["脾"]);
  assert.deepEqual(plan.reading.materials, ["qi_deficiency", "fluid_damp"]);
  assert.equal(care.id, "line-spleen-st-abdominal-breath");
});
