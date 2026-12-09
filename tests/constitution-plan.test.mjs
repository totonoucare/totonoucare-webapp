import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createScenarioRunner } from "./helpers/forecast-scenarios.mjs";

const { load, profiles } = await createScenarioRunner();
const { buildConstitutionPlan, buildConstitutionPlanSnapshot, buildConstitutionReview, planTargetScores } =
  await load("lib/diagnosis/v2/constitutionPlan.js");
const { buildResultCareExample, buildResultPlanFood } = await load("lib/diagnosis/v2/resultCareExample.js");
const { scoreDiagnosis } = await load("lib/diagnosis/v2/scoring.js");
const { getQuestions } = await load("lib/diagnosis/v2/questions.js");
const { validateDiagnosisAnswers } = await load("lib/diagnosis/v2/validateAnswers.js");
const { goalOptions, goalProjection } = await load("lib/diagnosis/v2/goals.js");

const { answer: answers, constitution: computed } = profiles[1];

test("食後の負担を伴う気の不足と水分の滞りから、六軸の次の目安を自動で出す", () => {
  const plan = buildConstitutionPlan(answers, computed);
  assert.deepEqual(plan.focus, ["qi_deficiency", "fluid_damp"]);
  assert.deepEqual(plan.tracking.map(item => item.key), ["fatigue_easy", "body_heaviness", "postmeal_burden"]);
  const projected = scoreDiagnosis({ ...answers, fatigue_easy: "sometimes", body_heaviness: "sometimes", postmeal_burden: "sometimes" });
  assert.deepEqual(plan.targetScores, projected.material_scores);
  for (const key of plan.focus) assert.ok(plan.targetScores[key] < computed.material_scores[key]);
  const snapshot = buildConstitutionPlanSnapshot(answers, computed);
  assert.deepEqual(planTargetScores(snapshot, computed.model_revision), plan.targetScores);
});

test("食事と動作の両方を、七つの方針を通さず本人の複数の傾向から選ぶ", () => {
  const plan = buildConstitutionPlan(answers, computed);
  const care = buildResultCareExample({ answers, computed, plan, symptomKey: "fatigue", carePreferences: { items: [{ key: "shizumeru" }] } });
  assert.deepEqual(care.selection_basis.supporting_patterns, plan.focus);
  assert.deepEqual(care.care_policies, []);
  assert.ok(care.care_method);
  assert.match(care.image.src, /care-movements/);
  const food = buildResultPlanFood({ plan, answers, computed, symptomKey: "fatigue" });
  assert.ok(food);
  assert.deepEqual(food.care_policies, []);
  for (const key of plan.focus) assert.ok(food.selection_basis.evidence.some(item => item.source === "constitution" && item.key === key));
});

test("前後の回答の違いを生活場面の言葉で伝え、残っている傾向も拾う", () => {
  const next = { ...answers, fatigue_easy: "sometimes" };
  const review = buildConstitutionReview(answers, next, scoreDiagnosis(next));
  assert.match(review, /いつもの用事で疲れを感じる場面が、前回より減って/);
  assert.match(review, /体や手足の重さは、今回も気になる/);
  assert.doesNotMatch(review, /外出|夕方|ときどきある/);
});

function checkedAnswers(values) {
  const input = { ...values, recent_symptoms: ["fatigue_with_activity"] };
  for (const question of getQuestions(input)) {
    if (!(question.key in input)) {
      input[question.key] = question.type === "multi"
        ? [question.options.find(option => option.value === "none")?.value || question.options[0].value]
        : question.options[0].value;
    }
  }
  const result = validateDiagnosisAnswers(input);
  assert.ok(result.ok, result.error);
  return result.answers;
}

const routeSource = (await readFile(new URL("../app/api/diagnosis/v2/events/[id]/route.js", import.meta.url), "utf8"))
  .replace(/^import[\s\S]*?;\n/gm, "").replace(/^export /gm, "");

function loadRoute(rows) {
  const supabaseServer = {
    auth: { getUser: async token => ({ data: { user: { id: token } } }) },
    from(table) {
      assert.equal(table, "diagnosis_events");
      let visible = rows;
      return {
        select() { return this; },
        eq(key, value) { visible = visible.filter(row => row[key] === value); return this; },
        lt(key, value) { visible = visible.filter(row => row[key] < value); return this; },
        order() { return this; },
        limit() { return this; },
        async single() { return { data: visible[0] }; },
        async maybeSingle() {
          const sorted = [...visible].sort((a, b) => b.created_at.localeCompare(a.created_at));
          return { data: sorted[0] || null };
        },
      };
    },
  };
  const imports = { supabaseServer, scoreDiagnosis, validateDiagnosisAnswers, goalOptions, goalProjection,
    buildConstitutionReview, planTargetScores, NextResponse: Response,
    hasValidGuestToken: async () => true, loadResultProfileState: async () => ({ is_current: false }) };
  return new Function(...Object.keys(imports), `${routeSource}\nreturn GET;`)(...Object.values(imports));
}

test("保存済みの直前のチェックと当時の目安を返し、他の利用者の結果を混ぜない", async () => {
  const previousAnswers = checkedAnswers(answers);
  const currentAnswers = checkedAnswers({ ...answers, fatigue_easy: "sometimes" });
  const scored = scoreDiagnosis(previousAnswers);
  const snapshot = buildConstitutionPlanSnapshot(previousAnswers, scored);
  const previous = { id: "previous", user_id: "owner", answers: previousAnswers, care_goal: null,
    computed: { ...scored, constitution_plan_snapshot: snapshot }, created_at: "2026-11-20T10:00:00Z" };
  const current = { id: "current", user_id: null, answers: currentAnswers, created_at: "2026-12-09T10:00:00Z" };
  const foreign = { ...previous, id: "foreign", user_id: "other", created_at: "2026-12-08T10:00:00Z" };
  const GET = loadRoute([current, previous, foreign]);
  const url = "https://example.com/api/diagnosis/v2/events/current";
  const response = await GET(new Request(url, { headers: { Authorization: "Bearer owner" } }), { params: { id: current.id } });
  const { data } = await response.json();
  assert.equal(data.previous_check.created_at, previous.created_at);
  assert.deepEqual(data.previous_check.target_scores, snapshot.target_scores);
  assert.equal(data.previous_goal, null);
  assert.match(data.previous_check.review, /前回より減って/);
  const guest = await GET(new Request(url), { params: { id: current.id } });
  assert.equal((await guest.json()).data.previous_check, null);
});
