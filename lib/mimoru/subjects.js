import { loadDailyCheckIn } from "@/lib/condition/checkInRepo";
import { DAILY_MOODS, symptomDescriptions } from "@/lib/condition/symptoms";
import { dailyCareInputs } from "@/lib/condition/dailyCareInputs";
import { supabaseServer } from "@/lib/supabaseServer";
import { loadRecordsProfile, loadRecentCompletedCare } from "@/lib/records/server";
import { buildMimoruProfileContext } from "./explanationContext";
import { buildForecastReasoningContext } from "@/lib/records/forecastReasoning";
import { buildWeatherGuide } from "@/lib/diagnosis/v2/weatherGuide";
import { scoreDiagnosis } from "@/lib/diagnosis/v2/scoring";
import { validateDiagnosisAnswers } from "@/lib/diagnosis/v2/validateAnswers";
import { loadResultProfileState } from "@/lib/diagnosis/v2/profileState";
import { hasValidGuestToken } from "@/lib/diagnosisGuestAccess";
import { SYMPTOM_LABELS } from "@/lib/diagnosis/v2/labels";
import { getRiskContext, resolveDisplayedCarePlan } from "@/app/radar/utils";
import { buildDisplayedCareItems } from "@/lib/radar_v1/careActionItems";
import { buildCareExplanationItems, buildResultCareExplanationInput } from "./careExplanationInput";
import { buildCareExplanationTargets } from "@/lib/radar_v1/careExplanationTargets";
import { buildResultCareExample } from "@/lib/diagnosis/v2/resultCareExample";
import { buildConstitutionPlan } from "@/lib/diagnosis/v2/constitutionPlan";
import { addDaysYmd } from "@/lib/records/analysis";
import { jstDateString } from "@/lib/dateJST";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function insightError(message, code, status = 400) {
  return Object.assign(new Error(message), { code, status });
}
function assertId(value) {
  if (!UUID.test(String(value || ""))) throw insightError("対象が見つかりません。", "invalid_subject");
}
export function normalizeInsightProfile(value = {}) {
  const a = value.axes || {};
  return {
    core_code: value.core_code, sub_labels: value.sub_labels || [],
    primary_meridian: value.primary_meridian || null, secondary_meridian: value.secondary_meridian || null,
    symptom_focus: value.symptom_focus,
    ...(Array.isArray(value.recent_symptoms) ? { recent_symptoms: value.recent_symptoms } : {}),
    axes: { yin_yang_score: a.reaction_score ?? a.yin_yang_score ?? 0, drive_score: a.reserve_score ?? a.drive_score ?? 0,
      obstruction_score: a.obstruction_score ?? 0, cold_score: a.cold_score ?? 0, heat_score: a.heat_score ?? 0,
      thermal_direction: a.thermal_direction ?? 0, thermal_mixed: Boolean(a.thermal_mixed), thermo_answer: a.thermo_answer || "neutral" },
    split_scores: value.split_scores || {}, material_scores: value.material_scores || null,
    score_scale: value.score_scale || value.split_scores?.scale || null,
    env: { sensitivity: value.env?.sensitivity || 0, vectors: value.env?.vectors || [] },
  };
}
export function constitutionInput(profile, { createdAt = null, answers = null } = {}) {
  const normalized = normalizeInsightProfile(profile);
  if (!normalized.core_code || !SYMPTOM_LABELS[normalized.symptom_focus]) throw insightError("体質チェックの結果を確認してください。", "constitution_required", 409);
  const { pressure, environment } = buildWeatherGuide({ computed: normalized, answers: answers || {} });
  const plan = answers ? buildConstitutionPlan(answers, normalized) : null;
  const example = buildResultCareExample({ computed: normalized,
    answers: { ...answers, env_vectors: normalized.env.vectors }, symptomKey: normalized.symptom_focus, createdAt, plan });
  return { constitution: buildMimoruProfileContext(normalized, plan),
    overview_style: plan?.reading?.names?.length
      ? "ミモルの図解。headline、opening、bridge、五臓の図と気血水の対応、closingの順に表示。図と対応は画面側で描く。"
      : "トリセツ冒頭のミモルの一枚のカード。見出しは画面側で表示。本文だけを親しみのある常体で書く。",
    weather_affinity: [pressure, ...environment],
    care_example: buildResultCareExplanationInput(example) };
}
export async function loadProfileConstitutionInput(userId, profile) {
  let createdAt = null;
  let answers = null;
  if (UUID.test(profile?.latest_event_id || "")) {
    const saved = await supabaseServer.from("constitution_events").select("source_event_id")
      .eq("id", profile.latest_event_id).eq("user_id", userId).maybeSingle();
    if (saved.error) throw saved.error;
    const eventId = saved.data?.source_event_id || profile.latest_event_id;
    const row = await supabaseServer.from("diagnosis_events").select("created_at,answers")
      .eq("id", eventId).eq("user_id", userId).maybeSingle();
    if (row.error) throw row.error;
    createdAt = row.data?.created_at || null;
    const validation = row.data && validateDiagnosisAnswers(row.data.answers);
    if (validation?.ok) answers = validation.answers;
  }
  return constitutionInput(profile, { createdAt, answers });
}
export async function loadResultSubject({ req, user, eventId }) {
  assertId(eventId);
  const { data: row, error } = await supabaseServer.from("diagnosis_events")
    .select("id,user_id,answers,created_at,result_ai_requested_at").eq("id", eventId).maybeSingle();
  if (error) throw error;
  if (!row || (row.user_id ? row.user_id !== user?.id : !await hasValidGuestToken({ req, supabase: supabaseServer, eventId }))) {
    throw insightError("この結果を表示できません。", "subject_not_found", 404);
  }
  const validation = validateDiagnosisAnswers(row.answers || {});
  if (!validation.ok) throw insightError("新しい体質チェックが必要です。", "retake_required", 409);
  const computed = scoreDiagnosis({ ...validation.answers,
    body_line_primary: row.answers?.body_line_primary, body_line_secondary: row.answers?.body_line_secondary });
  let profile = normalizeInsightProfile(computed);
  if (row.user_id && !computed.recent_symptoms) {
    const state = await loadResultProfileState(supabaseServer, user.id, eventId);
    if (state.is_current) {
      const current = await loadRecordsProfile(user.id);
      if (current?.symptom_focus) profile.symptom_focus = current.symptom_focus;
    }
  }
  return {
    eventId, profile, base: constitutionInput(profile, { createdAt: row.created_at, answers: validation.answers }),
    resultExplanationRequested: Boolean(row.result_ai_requested_at) && profile.symptom_focus === computed.symptom_focus,
  };
}
export async function loadForecastSubject({ user, forecastId, mode, lifestyleScene = "general", symptomFocus = null, forecastRevision = null, checkInRevision = null, forChat = false }) {
  assertId(forecastId);
  if (!["today", "tomorrow"].includes(mode)) throw insightError("対象日の区分を確認してください。", "invalid_mode");
  if (!["general", "desk", "screen", "carry", "sleep"].includes(lifestyleScene)) throw insightError("ケアの場面を確認してください。", "invalid_scene");
  const { data: raw, error } = await supabaseServer.from("radar_forecasts").select("*")
    .eq("id", forecastId).eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!raw) throw insightError("予報を読み直してください。", "subject_not_found", 404);
  const today = jstDateString(new Date());
  if (!forChat && raw.target_date !== (mode === "today" ? today : addDaysYmd(today, 1))) {
    throw insightError("日付が変わりました。予報を読み直してください。", "forecast_date_changed", 409);
  }
  const forecast = { ...raw, ...(raw.computed?.forecast_snapshot || {}), id: raw.id, target_date: raw.target_date, computed: raw.computed };
  const revision = raw.updated_at || raw.created_at || null;
  if (forecastRevision && revision && Date.parse(forecastRevision) !== Date.parse(revision)) {
    throw insightError("予報が更新されました。画面を読み直して質問する対象を選び直してください。", "forecast_revision_changed", 409);
  }
  const savedProfile = getRiskContext({ forecast })?.constitution_context;
  const currentProfile = await loadRecordsProfile(user.id) || {};
  const profile = normalizeInsightProfile(forChat && savedProfile?.core_code ? savedProfile : currentProfile);
  const isToday = mode === "today";
  if (isToday && forChat && !checkInRevision && SYMPTOM_LABELS[symptomFocus]) profile.symptom_focus = symptomFocus;
  const [care, completedCare, checkIn] = await Promise.all([
    supabaseServer.from("radar_care_plans").select("*").eq("forecast_id", raw.id).maybeSingle(),
    loadRecentCompletedCare(user.id, raw.target_date),
    isToday ? loadDailyCheckIn(user.id, raw.target_date) : null,
  ]);
  if (care.error) throw care.error;
  if (isToday && checkInRevision && Date.parse(checkInRevision) !== Date.parse(checkIn?.recorded_at)) {
    throw insightError("体調の記録が更新されました。画面を読み直してください。", "check_in_changed", 409);
  }
  const base = await loadProfileConstitutionInput(user.id, { ...profile, latest_event_id: currentProfile.latest_event_id });
  return buildForecastInsightSubject({ profile, base, forecast, raw, storedCarePlan: care.data, completedCare, mode, lifestyleScene, revision, checkIn });
}

export function buildForecastInsightSubject({ profile, base, forecast, raw, storedCarePlan = null, completedCare = [], mode, lifestyleScene = "general", revision = null, checkIn = null }) {
  const activeCheckIn = mode === "today" ? checkIn : null;
  const conditionInputs = dailyCareInputs(activeCheckIn);
  const carePlan = resolveDisplayedCarePlan({ forecast, storedCarePlan: storedCarePlan, riskContext: getRiskContext({ forecast }),
    mode, targetDate: raw.target_date, symptomFocus: profile.symptom_focus, completedCare, lifestyleScene, checkIn: activeCheckIn });
  const food = carePlan?.tomorrow_food_context || carePlan?.night_food || {};
  const tsuboSet = carePlan?.night_tsubo_set || {};
  const items = buildDisplayedCareItems({ food,
    tsuboPoints: tsuboSet.points || [], tsuboSet, sourceMode: mode });
  const explanationItems = buildCareExplanationTargets({ items, food, sourceMode: mode });
  return {
    profile, base, forecastId: raw.id, targetDate: raw.target_date, mode, lifestyleScene, items, explanationItems,
    daily: {
      target_date: raw.target_date, mode,
      symptom_focus: mode === "today" ? (conditionInputs ? conditionInputs.primary : profile.symptom_focus) : null,
      ...(activeCheckIn ? { reported_condition: {
        recorded_on: activeCheckIn.recorded_on,
        symptoms: symptomDescriptions(activeCheckIn.symptoms),
        no_symptoms_reported: activeCheckIn.symptoms.includes("none"),
        moods: DAILY_MOODS.filter(([key]) => activeCheckIn.moods.includes(key)).map(([, label]) => label),
      } } : {}),
      signal: forecast.signal, score: forecast.score_display_0_10 ?? forecast.score_0_10,
      forecast_reasoning: buildForecastReasoningContext(forecast),
      // Coordinates and free text are intentionally omitted from the AI input.
      selected_care: { role: "対象日の画面へ選定されたケアの提案", policies: carePlan?.care_theme?.policies || [], selection_reason: carePlan?.care_theme?.selection_reason || "",
        items: buildCareExplanationItems({ items: explanationItems, food, tsuboSet }) },
      forecast_revision: revision,
    },
  };
}

