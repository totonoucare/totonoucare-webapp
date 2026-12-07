export const SYMPTOM_GROUPS = [
  { key: "fatigue", label: "だるさ・疲労", options: [
    ["fatigue_with_activity", "少し動くと疲れる"],
    ["fatigue_eases_with_movement", "少し動くと体の重さが軽くなる"],
    ["fatigue_after_rest", "休んでも疲れが残る"],
  ] },
  { key: "headache", label: "頭痛", options: [
    ["headache_pulsing", "ズキンズキンと脈打つ"],
    ["headache_tight", "ギュッと締め付けられる"],
    ["headache_heavy", "頭が重い"],
  ] },
  { key: "sleep", label: "睡眠の悩み", options: [
    ["sleep_onset", "寝つきにくい"],
    ["sleep_waking", "途中で目が覚める"],
    ["sleep_light", "眠りが浅い"],
    ["sleep_unrefreshed", "起きても疲れが残る"],
  ] },
  { key: "digestion", label: "胃腸の不調", options: [
    ["digestion_pain", "胃が痛い"],
    ["digestion_postmeal", "食後に胃がもたれる"],
    ["digestion_bloating", "お腹が張る"],
    ["digestion_loose_stool", "便がゆるい"],
    ["digestion_constipation", "便が出にくい"],
  ] },
  { key: "mood", label: "気分の悩み", options: [
    ["mood_irritation", "イライラする"],
    ["mood_anxiety", "不安になる"],
    ["mood_restless", "焦って落ち着かない"],
    ["mood_low", "気分が沈む"],
  ] },
  { key: "neck_shoulder", label: "首・肩のこり", options: [
    ["neck_heavy", "ズシッと重だるい"],
    ["neck_tight", "張ってつっぱる"],
    ["neck_stabbing", "刺すように痛い"],
  ] },
  { key: "low_back_pain", label: "腰の痛み", options: [
    ["back_heavy", "重だるい"],
    ["back_tight", "張ってつっぱる"],
    ["back_stabbing", "刺すように痛い"],
  ] },
  { key: "swelling", label: "むくみ", options: [
    ["swelling_morning", "朝に顔や手がむくむ"],
    ["swelling_evening", "夕方に脚がむくむ"],
  ] },
  { key: "dizziness", label: "めまい・ふらつき", options: [
    ["dizziness_standing_up", "立ち上がるとクラッとする"],
    ["dizziness_while_standing", "立っているとふらつく"],
    ["dizziness_spinning", "目の前が回る感じがする"],
  ] },
];

export const DAILY_MOODS = [
  ["steady", "ふつう"], ["calm", "穏やか"], ["irritated", "イライラ"],
  ["anxious", "不安"], ["restless", "焦り"], ["low", "落ち込み"],
];

export const DAILY_SYMPTOM_GROUPS = SYMPTOM_GROUPS.filter(({ key }) => key !== "mood");

const MOOD_RANK = new Map(DAILY_MOODS.map(([key], index) => [key, index]));
const GROUP_KEYS = new Set(SYMPTOM_GROUPS.map(({ key }) => key));

// Order follows the choices on screen so tap order cannot change a plan.
export function normalizeSymptoms(values, { daily = false } = {}) {
  if (!Array.isArray(values) || values.length === 0 || new Set(values).size !== values.length) return null;
  if (values.includes("none")) return values.length === 1 ? ["none"] : null;
  const groups = daily ? DAILY_SYMPTOM_GROUPS : SYMPTOM_GROUPS;
  const found = groups.flatMap(({ key, options }) => {
    const details = options.filter(([value]) => values.includes(value)).map(([value]) => value);
    return daily && values.includes(key) ? [key, ...details] : details;
  });
  if (found.length !== values.length) return null;
  return found.filter(value => !GROUP_KEYS.has(value) || !groups.find(group => group.key === value)?.options.some(([key]) => found.includes(key)));
}

export function selectedSymptomGroups(values) {
  return SYMPTOM_GROUPS.filter(({ key, options }) =>
    values?.includes(key) || options.some(([value]) => values?.includes(value))
  );
}

export function symptomLabels(values) {
  const groups = selectedSymptomGroups(values);
  return groups.flatMap(({ key, label, options }) => values.includes(key)
    ? [label]
    : options.filter(([value]) => values.includes(value)).map(([, detail]) => detail)
  );
}

export function symptomDescriptions(values) {
  return selectedSymptomGroups(values).map(({ key, label, options }) => {
    if (values.includes(key)) return label;
    const details = options.filter(([value]) => values.includes(value)).map(([, detail]) => detail);
    return `${label}（${details.join("、")}）`;
  });
}

export function normalizeCheckIn(input) {
  const symptoms = normalizeSymptoms(input?.symptoms, { daily: true });
  const moods = input?.moods;
  if (!symptoms || !Array.isArray(moods) || moods.length > DAILY_MOODS.length ||
      (moods.includes("steady") && moods.length > 1) || new Set(moods).size !== moods.length || moods.some(value => !MOOD_RANK.has(value))) return null;
  const severity = input?.severity;
  if (severity != null && !["mild", "moderate", "strong"].includes(severity)) return null;
  return { ...(severity && !symptoms.includes("none") ? { severity } : {}), symptoms, moods: [...moods].sort((a, b) => MOOD_RANK.get(a) - MOOD_RANK.get(b)) };
}
