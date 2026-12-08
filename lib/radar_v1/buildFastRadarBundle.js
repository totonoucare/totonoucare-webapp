import { checkInWeatherTimeline } from "@/lib/condition/forecastFeedback";
import { fetchMetnoLocationForecast } from "@/lib/radar_v1/metnoClient";
import { hasPressureInterval, normalizeMetnoForTargetDate } from "@/lib/radar_v1/metnoNormalize";
import { buildWeatherStress } from "@/lib/radar_v1/weatherStress";
import {
  buildWeatherStressV2,
  RADAR_WEATHER_MODEL_VERSION,
  RADAR_ENVIRONMENT_GUIDANCE_VERSION,
} from "@/lib/radar_v1/weatherStressV2";
import { getRadarConstitutionProfile } from "@/lib/radar_v1/profileRepo";
import { getReviewFeedback } from "@/lib/radar_v1/reviewFeedback";
import { buildRiskContext } from "@/lib/radar_v1/buildRiskContext";
import { pickTcmPoints } from "@/lib/radar_v1/pickTcmPoints";
import { selectMtestPoint } from "@/lib/radar_v1/selectMtestPoint";
import { buildRadarPlan } from "@/lib/radar_v1/buildRadarPlan";
import { getPreviousMtestPointCode } from "@/lib/radar_v1/radarRepo";
import { nowJstParts } from "@/lib/radar_v1/timeJST";

const REVIEW_FEEDBACK_ENABLED = process.env.RADAR_REVIEW_FEEDBACK_ENABLED === "true";
const FORECAST_MODEL_SETTING = String(process.env.RADAR_FORECAST_MODEL_VERSION || "v2").toLowerCase();

export async function buildFastRadarBundle({
  userId,
  targetDate,
  location,
  generationSlot = "on_demand",
  profileOverride = null,
  radarProfile,
  checkInFeedback = null,
  loadWeather = fetchMetnoLocationForecast,
}) {
  const profile = profileOverride ?? radarProfile ?? await getRadarConstitutionProfile({ userId });
  if (!profile) {
    throw new Error("constitution_profile not found");
  }

  // 旧レビュー補正は検証用。V2の日々の体調記録による補正は別の入力で渡す。
  const reviewFeedback = !profileOverride && REVIEW_FEEDBACK_ENABLED
    ? await getReviewFeedback({
        userId,
        beforeDate: targetDate,
      })
    : null;

  const profileWithFeedback = {
    ...profile,
    review_feedback: reviewFeedback,
  };

  const { data: metnoData, meta: metnoMeta } = await loadWeather({
    lat: location.lat,
    lon: location.lon,
  });

  const includePreviousNightBridge = targetDate > nowJstParts().isoDate;

  const normalized = normalizeMetnoForTargetDate({
    metnoJson: metnoData,
    targetDate,
    includePreviousNightBridge,
  });

  if (!normalized.points.length) {
    const timeseries = metnoData.properties.timeseries;
    const first = timeseries[0]?.time ?? "none";
    const last = timeseries.at(-1)?.time ?? "none";
    throw new Error(`No forecast points for target_date ${targetDate} (MET range: ${first} to ${last})`);
  }

  const useV2 = FORECAST_MODEL_SETTING !== "v1";
  const weatherStress = useV2
    ? buildWeatherStressV2({
        points: normalized.points,
        previousNightBridgePoints: includePreviousNightBridge
          ? normalized.previousNightBridgePoints
          : null,
      })
    : buildWeatherStress({
        points: normalized.points,
        previousNightBridgePoints: includePreviousNightBridge
          ? normalized.previousNightBridgePoints
          : null,
      });

  const riskContext = buildRiskContext({
    profile: profileWithFeedback,
    weatherStress,
    forecastModelVersion: useV2 ? "v2" : "v1",
    checkInFeedback,
  });

  const tcmPoints = await pickTcmPoints({
    differentiation: riskContext.tcm_context,
    riskContext,
    targetDate,
    userId,
  });

  const previousPointCode = profileOverride ? null : await getPreviousMtestPointCode({
    userId,
    beforeDate: targetDate,
  });

  const mtestPoint = await selectMtestPoint({
    selectedLine: riskContext.mtest_context.selected_line,
    motherChild: { mode: riskContext.mtest_context.mode },
    weatherStress: {
      main_trigger: riskContext.summary.main_trigger,
      trigger_dir: riskContext.summary.trigger_dir,
      pressure_down_strength: riskContext.weather_context.pressure_down_strength,
      cold_strength: riskContext.weather_context.cold_strength,
      damp_strength: riskContext.weather_context.damp_strength,
    },
    previousPointCode,
  });

  const radarPlan = buildRadarPlan({
    riskContext,
    tcmPoints,
    mtestPoint,
    targetDate,
  });

  const vendorMeta = {
    metno: metnoMeta,
    available_dates: normalized.availableDates,
    pressure_windows: riskContext.meta.personalized_meta?.score_trace?.directional_loads || [],
    pressure_available: hasPressureInterval(normalized),
    point_count: normalized.points.length,
    previous_night_bridge_point_count:
      normalized.previousNightBridgePoints?.length || 0,
    previous_night_bridge_applied:
      Boolean(weatherStress?.meta?.night_bridge?.applied),
    partial_day: normalized.points.length < 24,
    previous_mtest_point_code: previousPointCode || null,
    review_feedback_enabled: REVIEW_FEEDBACK_ENABLED,
    review_feedback: reviewFeedback,
    ...(useV2 ? { environment_guidance_version: RADAR_ENVIRONMENT_GUIDANCE_VERSION } : {}),
    ...(useV2 && userId ? {
      check_in_weather_timeline: checkInWeatherTimeline(weatherStress.timeline),
      check_in_feedback_weights: checkInFeedback?.weights || {},
    } : {}),
    forecast_model_setting: useV2 ? "v2" : "v1",
    forecast_model_version:
      riskContext?.meta?.personalized_meta?.forecast_model_version ||
      (useV2
        ? "radar_forecast_v2_2026-07-23_pressure_response_integrated_directional_attention_2026-07-24"
        : "radar_forecast_v1"),
    radar_weather_extraction_version: useV2
      ? RADAR_WEATHER_MODEL_VERSION
      : "radar_v1_weather_day_only_plus_tomorrow_night_bridge_2026-05-06",
    snapshot_generation_slot: generationSlot,
    profile_fingerprint: buildProfileFingerprint(profile),
    location_fingerprint: `${Number(location.lat).toFixed(4)},${Number(location.lon).toFixed(4)}`,
  };

  return {
    profile,
    reviewFeedback,
    normalized,
    riskContext,
    radarPlan,
    vendorMeta,
  };
}

function buildProfileFingerprint(profile) {
  const payload = JSON.stringify({
    core_code: profile?.core_code || null,
    sub_labels: profile?.sub_labels || [],
    symptom_focus: profile?.symptom_focus || null,
    env: profile?.env || null,
    axes: profile?.axes || null,
    split_scores: profile?.split_scores || null,
    material_scores: profile?.material_scores || null,
    score_scale: profile?.score_scale || null,
  });
  let hash = 2166136261;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `pf_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
