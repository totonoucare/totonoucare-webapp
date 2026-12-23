import { explainMeal, explainMovement } from "./careRationale.js";
import { buildBaseCarePreferences, carePoliciesForMaterial } from "./carePreferences";
import { MATERIAL_SCORE_LABELS } from "./labels";
import { foodCombinationDetail, rankFoodCombinations } from "../../radar_v1/careRules/foodTcm";
import { buildMeridianLineCare, DAILY_LINE_ACTION_SYMPTOMS, DAILY_LINE_PROFILES } from "../../radar_v1/careRules/dailyCareV2";
import { getLineCareMethod, MERIDIAN_LINE_CARE } from "../../radar_v1/careRules/lineCareMethods";
import { lineCareConstitutionEvidence } from "../../radar_v1/careRules/lineCarePolicies";
import { getCareMovementImage } from "../../radar_v1/careMovementImages";
import { answerScore } from "./questions";

export const RESULT_CARE_EXAMPLE_VERSION = "result_goal_care_2026-12-08";

// Keep this example tied to the check. Reopening it must not turn the result
// into a new daily forecast or change the action on a later viewing day.
export function resultCareExampleDate(createdAt) {
  const stamp = typeof createdAt === "string" ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(stamp)) return "2026-08-31";
  return new Date(stamp + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function goalCareTheme(theme, goal) {
  return {
    ...theme,
    sub_labels: [...new Set([goal.material, ...theme.sub_labels])],
    policies: carePoliciesForMaterial(goal.material),
  };
}

export function buildResultGoalFood({ goal, computed, symptomKey, createdAt }) {
  if (!goal || !computed?.core_code) return null;
  const targetDate = resultCareExampleDate(createdAt);
  const theme = goalCareTheme({
    sub_labels: computed.sub_labels || [],
    symptom_focus: symptomKey,
    constitution_profile: {
      available: Boolean(computed.material_scores),
      score_scale: "0_100",
      material: computed.material_scores,
    },
  }, goal);
  const options = { theme, targetDate, mode: "today" };
  const recipe = rankFoodCombinations(options).find(candidate =>
    candidate.evidence.some(item => item.source === "constitution" && item.key === goal.material));
  if (!recipe) return null;
  const detail = foodCombinationDetail(recipe, { ...options, goalMaterial: goal.material });
  return { ...detail, goal_material_label: MATERIAL_SCORE_LABELS[goal.material] };
}

function relevantMaterials(computed, focus) {
  const scores = computed.material_scores || {};
  const noticeable = Object.keys(MATERIAL_SCORE_LABELS).filter(key => scores[key] >= 35)
    .sort((a, b) => scores[b] - scores[a]);
  return [...new Set([...focus, ...noticeable])];
}

export function buildResultPlanFood({ plan, answers, computed, symptomKey, createdAt }) {
  const materials = relevantMaterials(computed, plan.focus);
  const symptom = answers.recent_symptoms?.includes("none") ? null : plan.reading?.symptom || symptomKey;
  const constitutionThermal = {
    cold: answerScore(answers.cold_pattern) >= 0.5,
    heat: answerScore(answers.heat_pattern) >= 0.5,
  };
  if (!materials.length && !symptom && !constitutionThermal.cold && !constitutionThermal.heat) return null;
  const options = {
    targetDate: resultCareExampleDate(createdAt),
    constitutionThermal,
    theme: {
      sub_labels: materials,
      symptom_focus: symptom,
      constitution_profile: { available: true, score_scale: "0_100", material: computed.material_scores },
    },
  };
  // Prefer an already eligible pairing if its existing evidence also fits
  // the selected situation. Keep the food engine's exclusions and weighting.
  const fit = recipe => {
    const sceneMatch = recipe.evidence.some(row =>
      row.matched_functions.some(key => plan.reading?.food.includes(key)));
    return recipe.score + Number(sceneMatch) + 0.8 * recipe.evidence.filter(row =>
      row.source === "constitution" && plan.focus.includes(row.key)).length;
  };
  const recipe = rankFoodCombinations(options).sort((a, b) => fit(b) - fit(a) || a.id.localeCompare(b.id))[0];
  if (!recipe) return null;
  const detail = foodCombinationDetail(recipe, options);
  const mealReason = explainMeal(plan.reading, recipe.evidence);
  if (mealReason) return { ...detail, public_reason: mealReason, linked_reason: true };
  const matches = recipe.evidence.filter(row => row.source === "constitution" && plan.focus.includes(row.key));
  if (matches.length < 2) return detail;
  const labels = matches.map(row => MATERIAL_SCORE_LABELS[row.key]).join("と");
  const commonDigestion = matches.every(row => row.matched_functions.includes("健脾"));
  const reason = commonDigestion ? "食事から力を得る働きと水分をさばく働きを支える、という食養生の考え方で選びました。"
    : "食養生で、この二つの傾向に関係する働きを持つ食材を組み合わせています。";
  return { ...detail, public_reason: `${labels}の傾向を踏まえた一食です。${reason}` };
}

function buildConstitutionLineCare({ answers, computed, plan, symptom }) {
  const materials = relevantMaterials(computed, plan.focus);
  const candidates = Object.entries(MERIDIAN_LINE_CARE).flatMap(([code, items]) => {
    const checked = code === computed.primary_meridian ? 2 : code === computed.secondary_meridian ? 1 : 0;
    return items.flatMap(item => {
      const matches = lineCareConstitutionEvidence(item.id, materials);
      const direct = Boolean(symptom && DAILY_LINE_ACTION_SYMPTOMS[item.id]?.includes(symptom));
      const sceneMatch = item.id === plan.reading?.movement;
      if (!sceneMatch && !matches.length && !direct && !checked) return [];
      const constitutionFit = matches.reduce((sum, { material }) => sum +
        computed.material_scores[material] / 100 + (plan.focus.includes(material) ? 2 : 0), 0);
      const movementFit = item.care_kind !== "movement" ? 0
        : answers.movement_response === "more_tired" ? -3 : answers.movement_response === "easier" ? 1 : 0;
      const score = constitutionFit + 2 * Number(direct) + checked + movementFit;
      return [{ item, code, matches, direct, checked, score, sceneMatch }];
    });
  }).sort((a, b) => Number(b.sceneMatch) - Number(a.sceneMatch) || b.score - a.score || a.item.id.localeCompare(b.item.id));
  const best = candidates[0];
  if (!best) return null;

  const method = getLineCareMethod(best.item.id);
  const patterns = best.matches.map(match => match.material);
  const link = explainMovement(plan.reading, best.sceneMatch, patterns);
  const labels = patterns.map(key => MATERIAL_SCORE_LABELS[key]).join("と");
  const reason = labels ? `体質チェックで見られた${labels}を踏まえて選びました。`
    : best.checked ? "体質チェックで選んだ、負担が気になる体のラインに合わせました。"
      : "最近よく出る不調に合わせた動作です。";
  return {
    ...best.item,
    care_method: method,
    meridian_code: best.code,
    line_label: DAILY_LINE_PROFILES[best.code].label,
    selection_reason: link || reason,
    guidance_note: [method?.pressure, method?.precaution].filter(Boolean).join(" "),
    selection_basis: {
      ...(link ? { movement_reason: link } : {}),
      ...(best.sceneMatch ? { care_scene: plan.reading.evidence || plan.reading.title } : {}),
      checked_rank: best.checked ? 3 - best.checked : null,
      symptom: best.direct ? symptom : null,
      supporting_patterns: patterns,
      constitution_evidence: best.matches,
    },
  };
}

export function buildResultCareExample({
  answers = {},
  computed = {},
  symptomKey = null,
  createdAt = null,
  carePreferences = null,
  goal = null,
  plan = null,
} = {}) {
  if (!computed?.core_code) return null;

  const symptom = plan && answers.recent_symptoms?.includes("none") ? null
    : plan?.reading?.symptom || symptomKey || answers?.symptom_focus || computed?.symptom_focus || "fatigue";
  const preferences = plan ? null : carePreferences || buildBaseCarePreferences({ answers, computed, symptomKey: symptom });
  const targetDate = resultCareExampleDate(createdAt);
  const subLabels = Array.isArray(computed.sub_labels)
    ? [...new Set(computed.sub_labels.map(value => typeof value === "object" ? value?.code : value).filter(Boolean))]
    : [];
  const theme = {
    mode: "today",
    target_date: targetDate,
    // Weather answers remain preferences. No measured weather, location,
    // forecast load or actual execution history is assumed in this example.
    trigger_key: "none",
    secondary_trigger_key: null,
    signal: 0,
    stimulus: "動作ごとの手技と時間を目安にする",
    policies: preferences?.items || [],
    core_code: computed.core_code,
    sub_labels: subLabels,
    symptom_focus: symptom,
    primary_meridian: computed.primary_meridian || null,
    secondary_meridian: computed.secondary_meridian || null,
  };
  const goalLine = !plan && goal && buildMeridianLineCare({ theme: goalCareTheme(theme, goal), goalMaterial: goal.material });
  const line = plan ? buildConstitutionLineCare({ answers, computed, plan, symptom })
    : goalLine || buildMeridianLineCare({ theme });
  if (!line) return null;
  const careGoal = goalLine ? {
    key: goal.key, label: goal.label, material: goal.material,
    material_label: MATERIAL_SCORE_LABELS[goal.material],
  } : null;

  const checkPrompt = line.care_kind === "breath"
    ? "息を吐く前後で、肩や手を当てた場所の力みが変わるか確かめてみてください。"
    : line.care_kind === "movement"
      ? "動かす前後で、その場所のこわばりや動かしやすさが変わるか確かめてみてください。"
      : "触れる前後で、その場所の張りや重さの感じが変わるか確かめてみてください。";
  return {
    id: line.id,
    kind: "line_care",
    title: line.title,
    action: line.action,
    care_method: line.care_method,
    image: getCareMovementImage(line.id),
    goal: careGoal,
    short_reason: line.selection_reason,
    public_reason: line.reason,
    guidance: `${line.guidance_note.replace(/^今日は/, "")}痛みが出る時は中止してください。`,
    check_prompt: plan?.reading?.movement === line.id ? plan.reading.check : checkPrompt,
    meridian_code: line.meridian_code,
    line_label: line.line_label,
    care_policy: line.care_policy,
    care_policies: line.care_policies || [],
    selection_basis: {
      ...line.selection_basis,
      target_date: targetDate,
      goal: careGoal,
      signal: 0,
      trigger_key: null,
      secondary_trigger_key: null,
    },
    example_version: RESULT_CARE_EXAMPLE_VERSION,
    basis_label: "体質チェックの結果に合わせた、ほぐすケアの例です。",
  };
}
