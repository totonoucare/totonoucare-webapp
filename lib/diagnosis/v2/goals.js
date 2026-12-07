import { FREQ5_OPTIONS } from "./questions.js";
import { scoreDiagnosis } from "./scoring.js";

export const GOALS = [
  ["fatigue_easy", "夕方まで自分のペースで動きたい", "qi_deficiency"],
  ["recovery_lag", "朝、前日の疲れを持ち越さずに起きたい", "qi_deficiency"],
  ["body_heaviness", "手足の重さが気にならず外出したい", "fluid_damp"],
  ["stress_variability", "緊張する日も落ち着いて過ごしたい", "qi_stagnation"],
  ["fixed_discomfort", "こわばりを気にせず動きたい", "blood_stasis"],
  ["visual_depletion", "目を使う作業を楽に続けたい", "blood_deficiency"],
  ["general_dryness", "乾きが気になる日を減らしたい", "fluid_deficiency"],
];

export function goalOptions(answers) {
  return GOALS.map(([key, label, material]) => ({
    key, label, material, level: FREQ5_OPTIONS.findIndex(option => option.value === answers?.[key]),
  })).filter(option => option.level > 0).sort((a, b) => b.level - a.level);
}

export function goalProjection(answers, key) {
  const goal = goalOptions(answers).find(item => item.key === key);
  if (!goal) return null;
  const next = FREQ5_OPTIONS[goal.level - 1];
  return { ...goal, currentLabel: FREQ5_OPTIONS[goal.level].label, nextLabel: next.label,
    target: scoreDiagnosis({ ...answers, [key]: next.value }).material_scores[goal.material] };
}
