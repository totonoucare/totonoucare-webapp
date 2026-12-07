import { DAILY_MOODS, selectedSymptomGroups, symptomDescriptions } from "./symptoms.js";

const FOOD_PRIORITY = ["digestion", "swelling", "sleep", "fatigue", "dizziness", "mood", "headache", "neck_shoulder", "low_back_pain"];
const MOVEMENT_PRIORITY = ["low_back_pain", "neck_shoulder", "headache", "dizziness", "sleep", "mood", "swelling", "fatigue", "digestion"];

// Narrow clues steer the care policy. The constitution, weather and body
// lines are still evaluated by the existing care rules.
const SYMPTOM_POLICIES = {
  fatigue_with_activity: "sasaeru",
  fatigue_after_rest: "sasaeru",
  fatigue_eases_with_movement: "meguraseru",
  headache_pulsing: "shizumeru",
  headache_tight: "yurumeru",
  headache_heavy: "nagasu",
  sleep_onset: "shizumeru",
  sleep_waking: "shizumeru",
  sleep_light: "shizumeru",
  sleep_unrefreshed: "sasaeru",
  digestion_postmeal: "sasaeru",
  digestion_bloating: "yurumeru",
  digestion_loose_stool: "sasaeru",
  neck_tight: "yurumeru",
  neck_heavy: "nagasu",
  back_tight: "yurumeru",
  back_heavy: "nagasu",
  swelling_morning: "nagasu",
  swelling_evening: "nagasu",
  dizziness_standing_up: "sasaeru",
};

const MOOD_POLICIES = {
  irritated: "yurumeru",
  anxious: "shizumeru",
  restless: "shizumeru",
  low: "sasaeru",
};

export function dailyCareInputs(checkIn) {
  if (!checkIn) return null;
  const groups = new Map(selectedSymptomGroups(checkIn.symptoms).map(group => [group.key, group]));
  const moodPolicies = new Set(checkIn.moods.map(mood => MOOD_POLICIES[mood]).filter(Boolean));
  const symptomPolicies = new Set(checkIn.symptoms.map(symptom => SYMPTOM_POLICIES[symptom]).filter(Boolean));
  const moodFocus = moodPolicies.size ? "mood" : null;
  const food = FOOD_PRIORITY.find(key => groups.has(key)) || moodFocus;
  const movement = MOVEMENT_PRIORITY.find(key => groups.has(key)) || moodFocus;
  const policyWeights = {};
  for (const policy of symptomPolicies) policyWeights[policy] = checkIn.severity === "strong" ? 1.35 : checkIn.severity === "mild" ? 0.95 : 1.1;
  for (const policy of moodPolicies) policyWeights[policy] = (policyWeights[policy] || 0) + 0.85;
  function reportedLabel(focus) {
    const group = groups.get(focus);
    if (group) {
      const example = group.options.find(([key]) => checkIn.symptoms.includes(key))?.[1];
      return example ? `記録した${group.label}（${example}）` : `記録した${group.label}`;
    }
    if (focus === "mood") {
      const mood = DAILY_MOODS.find(([key]) => MOOD_POLICIES[key] && checkIn.moods.includes(key))?.[1];
      if (mood) return `記録した気分（${mood}）`;
    }
    return null;
  }

  return { food, movement, primary: movement, foodLabel: reportedLabel(food), movementLabel: reportedLabel(movement), policyWeights };
}

// Display recorded answers that scored for the selected item, directly or
// through an assigned care policy. A neutral mood supplies no such evidence.
export function getCareRecordLabels(checkIn, { symptom = null, policies = [] } = {}) {
  if (!checkIn) return [];
  const policyKeys = new Set(policies.map(policy => policy.key));
  const group = selectedSymptomGroups(checkIn.symptoms).find(group => group.key === symptom);
  const directOptions = new Set(group?.options.map(([key]) => key));
  const symptoms = checkIn.symptoms.filter(key =>
    key === symptom || directOptions.has(key) || policyKeys.has(SYMPTOM_POLICIES[key])
  );
  const moods = DAILY_MOODS.filter(([key]) =>
    MOOD_POLICIES[key] && checkIn.moods.includes(key) && (symptom === "mood" || policyKeys.has(MOOD_POLICIES[key]))
  ).map(([, label]) => `気分（${label}）`);
  return [...symptomDescriptions(symptoms), ...moods];
}
