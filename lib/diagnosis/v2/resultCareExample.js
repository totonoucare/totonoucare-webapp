import { buildBaseCarePreferences, carePoliciesForMaterial } from "./carePreferences";
import { MATERIAL_SCORE_LABELS } from "./labels";
import { foodCombinationDetail, rankFoodCombinations } from "../../radar_v1/careRules/foodTcm";
import { buildMeridianLineCare } from "../../radar_v1/careRules/dailyCareV2";
import { getCareMovementImage } from "../../radar_v1/careMovementImages";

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

export function buildResultCareExample({
  answers = {},
  computed = {},
  symptomKey = null,
  createdAt = null,
  carePreferences = null,
  goal = null,
} = {}) {
  if (!computed?.core_code) return null;

  const symptom = symptomKey || answers?.symptom_focus || computed?.symptom_focus || "fatigue";
  const preferences = carePreferences || buildBaseCarePreferences({ answers, computed, symptomKey: symptom });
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
    policies: preferences.items || [],
    core_code: computed.core_code,
    sub_labels: subLabels,
    symptom_focus: symptom,
    primary_meridian: computed.primary_meridian || null,
    secondary_meridian: computed.secondary_meridian || null,
  };
  const goalLine = goal && buildMeridianLineCare({ theme: goalCareTheme(theme, goal), goalMaterial: goal.material });
  const line = goalLine || buildMeridianLineCare({ theme });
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
    check_prompt: checkPrompt,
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
