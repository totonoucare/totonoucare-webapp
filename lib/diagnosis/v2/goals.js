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

const DAILY_ACTIONS = {
  fatigue_easy: "疲れが出やすい時間を思い出し、その少し前に座って休める時間を決めておきましょう。",
  recovery_lag: "夜に残しがちな用事を一つ選び、翌日に回せる日は、寝る前の休む時間にしましょう。",
  body_heaviness: "座る時間が長くなる日は、出かける支度の前に少し立ち、足首をゆっくり動かしてみましょう。",
  stress_variability: "緊張しそうな用事の前に、肩とあごの力を抜き、ゆっくり息を吐く時間を取りましょう。",
  fixed_discomfort: "同じ姿勢が続く作業は区切りを決め、こわばる前に一度姿勢を変えましょう。",
  visual_depletion: "画面や細かいものを見る作業を区切り、ときどき目を離して遠くを眺めましょう。",
  general_dryness: "乾きが気になる場面を振り返り、長く過ごす場所では、飲み物を手の届くところに置きましょう。",
};

export function goalOptions(answers) {
  return GOALS.map(([key, label, material]) => ({
    key, label, material, level: FREQ5_OPTIONS.findIndex(option => option.value === answers?.[key]),
  })).filter(option => option.level > 0).sort((a, b) => b.level - a.level);
}

export function goalProjection(answers, key) {
  const goal = goalOptions(answers).find(item => item.key === key);
  if (!goal) return null;
  const next = FREQ5_OPTIONS[goal.level - 1];
  return { ...goal, dailyAction: DAILY_ACTIONS[goal.key], currentLabel: FREQ5_OPTIONS[goal.level].label, nextLabel: next.label,
    target: scoreDiagnosis({ ...answers, [key]: next.value }).material_scores[goal.material] };
}
