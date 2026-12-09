import { habitForAnswer } from "./goals.js";
import { MATERIAL_SCORE_LABELS } from "./labels.js";
import { answerScore, FREQ5_OPTIONS } from "./questions.js";
import { scoreDiagnosis } from "./scoring.js";

const MATERIALS = Object.keys(MATERIAL_SCORE_LABELS);
const NOTICEABLE_SCORE = 35;

// Each observation comes from a frequency question. The text describes the
// experience asked about, so a change in frequency can be read in daily terms.
const OBSERVATIONS = {
  fatigue_easy: { materials: ["qi_deficiency"], name: "普段の疲れやすさ", experience: "いつもの用事で疲れを感じる場面" },
  recovery_lag: { materials: ["qi_deficiency"], name: "疲れの持ち越し", experience: "休んでも翌日まで疲れが残ること" },
  qi_obstruction: { materials: ["qi_stagnation"], name: "張りやつかえ", experience: "胸やお腹などの張りやつかえを感じること" },
  stress_variability: { materials: ["qi_stagnation"], name: "緊張したときの不調", experience: "緊張や気分の変化とともに張りや不調が気になること" },
  body_heaviness: { materials: ["fluid_damp"], name: "体や手足の重さ", experience: "体や手足の重さや、むくんだ感じが気になること" },
  postmeal_burden: { materials: ["fluid_damp", "qi_deficiency"], name: "食後の重さやだるさ", experience: "食後に張りや重さ、だるさなどが気になること" },
  fixed_discomfort: { materials: ["blood_stasis"], name: "同じ場所に残る不調", experience: "同じ場所に痛みやこわばりが残ること" },
  visual_depletion: { materials: ["blood_deficiency"], name: "目を使ったあとの疲れ", experience: "目を使ったあとに疲れやかすみを感じること" },
  orthostatic_unsteadiness: { materials: ["blood_deficiency", "qi_deficiency"], name: "立つときのふらつき", experience: "立ち上がったときや長く立ったときにふらつくこと" },
  general_dryness: { materials: ["fluid_deficiency"], name: "目や喉、肌などの乾き", experience: "目や喉、肌などに乾きが続くこと" },
  dry_stool: { materials: ["fluid_deficiency"], name: "便の硬さ", experience: "便が乾いて硬くなること" },
};

const MATERIAL_AIMS = {
  qi_deficiency: "普段の活動に使える力を保つために、食事や生活のリズムを見直します。",
  qi_stagnation: "胸やお腹などに張りやつかえが残りにくいよう、呼吸や姿勢を切り替えられる場面をつくります。",
  blood_deficiency: "食事で体を養う習慣をつくりながら、目の使い方や立ち続ける場面など、負担が現れやすいところを見ていきます。",
  blood_stasis: "同じ場所に痛みやこわばりが残る傾向に合わせ、その場所に負担がかかり続ける動きや姿勢を見直します。",
  fluid_deficiency: "乾きが続きやすい場面を手がかりに、こまめに水分をとれる習慣と過ごす環境を見直します。",
  fluid_damp: "体の重さや食後の過ごしやすさを手がかりに、食事や体を動かす習慣を見直します。",
};

const RELATED_TENDENCIES = [
  {
    materials: ["qi_deficiency", "fluid_damp"],
    observation: "postmeal_burden",
    reason: "疲れやすさと食後の負担が一緒に出ています。東洋医学では、食事から力を得る働きと、水分をさばく働きを一緒に支えるところから考えます。",
    habit: "fatigue_easy",
  },
  {
    materials: ["qi_stagnation", "blood_stasis"],
    observation: "stress_variability",
    reason: "緊張などで不調が変わる傾向と、同じ場所にこわばりや痛みが残る傾向があります。力が入る場面と、そのあとも負担が残る場所を一緒に見ていきます。",
    habit: "fixed_discomfort",
  },
  {
    materials: ["blood_deficiency", "fluid_deficiency"],
    observation: "general_dryness",
    reason: "体を養う力と潤いの不足が気になります。乾きや疲れの出方を見ながら、食事と水分を日々無理なくとれる形をつくります。",
    habit: "general_dryness",
  },
];

const HABIT_FOR_OBSERVATION = {
  qi_obstruction: "stress_variability",
  postmeal_burden: "fatigue_easy",
  orthostatic_unsteadiness: "fatigue_easy",
  dry_stool: "general_dryness",
};

export function buildConstitutionPlan(answers = {}, computed = {}) {
  const scores = computed.material_scores || {};
  const ranked = MATERIALS.filter(key => scores[key] >= NOTICEABLE_SCORE).sort((a, b) => scores[b] - scores[a]);
  const related = RELATED_TENDENCIES.find(group => group.materials.includes(ranked[0]) &&
    group.materials.every(key => ranked.includes(key)) && answerScore(answers[group.observation]) >= 0.5);
  const focus = related?.materials || ranked.slice(0, 2);
  const observed = Object.keys(OBSERVATIONS).filter(key => answerScore(answers[key]) > 0)
    .sort((a, b) => answerScore(answers[b]) - answerScore(answers[a]));

  const chosen = new Set();
  for (const material of focus) {
    const candidates = observed.filter(key => !chosen.has(key) && OBSERVATIONS[key].materials.includes(material));
    const direct = candidates.find(key => OBSERVATIONS[key].materials[0] === material);
    if (direct || candidates[0]) chosen.add(direct || candidates[0]);
  }
  if (related) chosen.add(related.observation);
  if (!focus.length) {
    for (const key of observed.filter(key => answerScore(answers[key]) >= 0.5).slice(0, 2)) chosen.add(key);
  }

  const nextAnswers = { ...answers };
  for (const key of chosen) {
    const index = FREQ5_OPTIONS.findIndex(option => option.value === answers[key]);
    if (index > 0) nextAnswers[key] = FREQ5_OPTIONS[index - 1].value;
  }
  const tracking = [...chosen].map(key => ({ key, ...OBSERVATIONS[key] }));
  const habitKey = related?.habit || HABIT_FOR_OBSERVATION[tracking[0]?.key] || tracking[0]?.key;
  const nextScores = focus.length && tracking.length ? scoreDiagnosis(nextAnswers).material_scores : null;

  return {
    focus,
    tracking,
    title: focus.length ? `${focus.map(key => MATERIAL_SCORE_LABELS[key]).join("と")}を整える` : "今のバランスを保つ",
    reason: related?.reason || focus.map(key => MATERIAL_AIMS[key]).join("") ||
      "普段の暮らしの中で、疲れや重さ、乾きなどが気になる場面が変わるかを次のチェックで見ていきます。",
    habit: habitForAnswer(answers, habitKey),
    targetScores: nextScores,
  };
}

export function buildConstitutionPlanSnapshot(answers, computed) {
  const { targetScores } = buildConstitutionPlan(answers, computed);
  return targetScores ? { score_revision: computed.model_revision, target_scores: targetScores } : null;
}

export function planTargetScores(snapshot, scoreRevision) {
  const scores = snapshot?.target_scores;
  if (snapshot?.score_revision !== scoreRevision ||
      !MATERIALS.every(key => Number.isFinite(scores?.[key]) && scores[key] >= 0 && scores[key] <= 100)) return null;
  return scores;
}

export function buildConstitutionReview(previous, current, computed) {
  const tracked = buildConstitutionPlan(current, computed).tracking.map(row => row.key);
  const comparisons = Object.entries(OBSERVATIONS).flatMap(([key, description]) => {
    const before = answerScore(previous[key]);
    const after = answerScore(current[key]);
    if (before === null || after === null) return [];
    return [{ ...description, difference: after - before, after, priority: tracked.includes(key) ? 1 : 0 }];
  });
  const changed = comparisons.filter(item => item.difference !== 0)
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference) || b.priority - a.priority || b.after - a.after);
  const ongoing = comparisons.filter(item => !item.difference && item.after >= 0.75)
    .sort((a, b) => b.priority - a.priority || b.after - a.after);
  const first = changed[0];
  const sentence = item => item.difference < 0 ? `${item.experience}が、前回より減ってきたようです。`
    : item.difference > 0 ? `${item.experience}が、前回より増えているようです。`
    : `${item.name}は、今回も気になることが多いようですね。`;
  if (first) {
    const otherTendency = item => !item.materials.some(key => first.materials.includes(key));
    const second = changed.find(item => item.difference * first.difference < 0) || changed[1] ||
      ongoing.find(otherTendency) || ongoing[0];
    return [first, second].filter(Boolean).map(sentence).join("");
  }
  return `普段の不調の出方は、前回と似ています。${ongoing[0] ? sentence(ongoing[0]) : "次のチェックでも、過ごし方に変化が出てくるか見ていきましょう。"}`;
}
