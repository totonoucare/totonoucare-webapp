/**
 * Constitution-aware forecast model v2.
 *
 * Weather decides how strongly the body is shaken. Continuous constitution
 * axes decide vulnerability and likely reaction style. All six qi/blood/fluid
 * scores are retained as the manifestation profile instead of being reduced to
 * only two labels.
 */

export const RADAR_FORECAST_MODEL_VERSION = "radar_forecast_v2_2026-12-04_load_anchors_condition_check_ins";

const UNIVERSAL_SHARE = 0.5;
const PERSONAL_SHARE = 0.5;
const PUBLIC_NEUTRAL_AFFINITY = 0.55;
const PUBLIC_REFERENCE_PROFILE = Object.freeze({
  kind: "neutral_reference",
  label: "参考体質",
  reaction_balance: "balanced",
  reserve_level: "standard",
  affinity_policy: "flat_midpoint",
});
const SECONDARY_MIN_LOAD = 0.24;
const SECONDARY_MIN_RATIO = 0.45;
const MOISTURE_RELIEF_TRANSITION_SHARE = 0.2;

const ACUTE_SCORE_WEIGHTS = [10.2, 2.4, 1.2];
const PERSONAL_ABSOLUTE_SCORE_MAX = 10.4;
const RESERVE_MIN = 0.9;
const RESERVE_MAX = 1.1;
const AFFINITY_BASE = 0.32;
const AFFINITY_MIN = 0.25;
const AFFINITY_MAX = 0.95;

const WEATHER_EVENT_KEYS = [
  "pressure_shift",
  "temperature_shift",
  "cold",
  "heat",
  "damp",
  "dry",
];

const STATIC_WEATHER_COMPATIBILITY_KEYS = ["temp_shift", "cold", "heat", "damp", "dry"];

// The accelerator/brake axis is a summary of the reaction style, not a
// synonym for heat/cold or dry/damp. Its contribution therefore stays small.
// The six material scores and the user's direct answers carry the larger,
// weather-specific part of personal affinity.
const MATERIAL_AFFINITY_WEIGHTS = {
  // Shared by the constitution guide and daily forecast. These design weights
  // express susceptibility to pressure CHANGE; physical direction and the
  // body's reaction style keep their existing, separate roles. The maximum
  // combined material addition is 0.30, comparable to other weather channels.
  pressure_shift: {
    qi_deficiency: 0.07,
    qi_stagnation: 0.06,
    blood_deficiency: 0.03,
    blood_stasis: 0.04,
    fluid_deficiency: 0.02,
    fluid_damp: 0.08,
  },
  heat: {
    qi_stagnation: 0.1,
    fluid_deficiency: 0.12,
    blood_deficiency: 0.07,
  },
  cold: {
    qi_deficiency: 0.1,
    blood_stasis: 0.08,
    fluid_damp: 0.07,
    blood_deficiency: 0.04,
  },
  damp: {
    fluid_damp: 0.17,
    qi_deficiency: 0.08,
  },
  dry: {
    fluid_deficiency: 0.18,
    blood_deficiency: 0.08,
    qi_stagnation: 0.03,
  },
};

const MATERIAL_KEYS = [
  "qi_deficiency",
  "qi_stagnation",
  "blood_deficiency",
  "blood_stasis",
  "fluid_deficiency",
  "fluid_damp",
];

export function personalizeForecastV2({ weatherStress, constitution, checkInFeedback = null }) {
  return buildForecastV2({ weatherStress, constitution, publicNeutral: false, checkInFeedback });
}

export function personalizePublicForecastV2({ weatherStress }) {
  return buildForecastV2({ weatherStress, constitution: {}, publicNeutral: true });
}

function buildForecastV2({ weatherStress, constitution, publicNeutral, checkInFeedback = null }) {
  if (!weatherStress) throw new Error("personalizeForecastV2: weatherStress is required");

  const profile = normalizeConstitution(constitution);
  const weather = normalizeWeatherEvents(weatherStress);
  const affinityProfile = publicNeutral
    ? buildNeutralAffinities(PUBLIC_NEUTRAL_AFFINITY)
    : buildAffinities(profile, weatherStress);
  const checkInWeights = publicNeutral ? {} : (checkInFeedback?.weights || {});
  const affinities = { ...affinityProfile.weights };
  const appliedCheckInWeights = {};
  for (const key of [...WEATHER_EVENT_KEYS, "moisture_shift"]) {
    const change = checkInWeights[key];
    if (!Number.isFinite(change) || !change) continue;
    appliedCheckInWeights[key] = clamp(change, -0.08, 0.08);
    if (key !== "moisture_shift") {
      affinities[key] = round3(clamp(affinities[key] + appliedCheckInWeights[key], AFFINITY_MIN, AFFINITY_MAX));
    }
  }
  const moistureShiftBonus = appliedCheckInWeights.moisture_shift || 0;
  const eventLoads = buildEventLoads(weather, affinities);
  const reserveScalar = buildReserveScalar(profile);
  const manifestation = buildManifestationProfile(profile);
  const grouped = attachBodyResponseToGroups(addPersonalLoads(
    buildGroupedLoads({ eventLoads, weather, affinities, weatherStress, moistureShiftBonus }),
    reserveScalar,
    weatherStress
  ), manifestation.reaction_direction);
  const rankedGroups = Object.values(grouped).sort((a, b) => b.effective_load - a.effective_load);
  const triggerFactors = buildTriggerFactors(
    rankedGroups,
    weatherStress,
    manifestation.reaction_direction
  );
  const primary = triggerFactors[0] || emptyTriggerFactor(
    weatherStress,
    manifestation.reaction_direction
  );
  const secondary = triggerFactors[1] || null;
  const scoreTrace = computeScore({
    rankedGroups,
    eventLoads,
    weather,
    affinities,
    reserveScalar,
    weatherStress,
    moistureShiftBonus,
  });
  const scorePrecise = scoreTrace.final_score_0_10;
  const score = clampInt(scorePrecise, 0, 10);
  const signal = forecastSignalFromScoreV2(scorePrecise);
  const compat = exactToCompat(primary.exact, primary.direction);
  const selectedPeak = primary?.peak_start
    ? {
        start: primary.peak_start,
        end: primary.peak_end,
        direction: primary.attention_direction || null,
      }
    : null;

  return {
    model_version: RADAR_FORECAST_MODEL_VERSION,
    score_0_10: score,
    score_display_0_10: round1(scorePrecise),
    score_precise_0_10: round1(scorePrecise),
    signal,
    exact_main_trigger: primary.exact,
    personal_main_trigger_exact: primary.exact,
    personal_secondary_trigger_exact: secondary?.exact || null,
    personal_main_event_key: primary.event_key || null,
    pressure_direction: weatherStress?.pressure_direction || null,
    moisture_state: weatherStress?.moisture_state || weatherStress?.meta?.moisture?.state || null,
    pressure_response_direction: manifestation.reaction_direction,
    reaction_direction: manifestation.reaction_direction,
    reference_profile: publicNeutral ? PUBLIC_REFERENCE_PROFILE : null,
    environmental_cautions: Array.isArray(weatherStress?.environmental_cautions)
      ? weatherStress.environmental_cautions
      : [],
    trigger_factors: triggerFactors,
    main_trigger: compat.main_trigger,
    trigger_dir: compat.trigger_dir,
    active_peak_start: selectedPeak?.start || weatherStress?.active_peak_start || null,
    active_peak_end: selectedPeak?.end || weatherStress?.active_peak_end || null,
    full_day_peak_start: selectedPeak?.start || weatherStress?.full_day_peak_start || null,
    full_day_peak_end: selectedPeak?.end || weatherStress?.full_day_peak_end || null,
    meta: {
      forecast_model_version: RADAR_FORECAST_MODEL_VERSION,
      forecast_model: {
        weather_groups: ["pressure", "temperature", "moisture"],
        group_overlap_policy: "three_ui_groups_with_temperature_moisture_absolute_deduplication",
        universal_weather_share: UNIVERSAL_SHARE,
        personal_affinity_share: PERSONAL_SHARE,
        public_neutral_affinity: publicNeutral ? PUBLIC_NEUTRAL_AFFINITY : null,
        personalized: !publicNeutral,
        direction_role: "secondary_modifier_and_presentation",
        pressure_contract: {
          physical_event: "pressure_shift",
          physical_direction_field: "pressure_direction",
          body_response_field: "pressure_response_direction",
          legacy_exact_field: "personal_main_trigger_exact",
        },
        comfort_direction_policy: "away_from_band_primary_toward_band_transition_only",
        moisture_contract: {
          environment_state_field: "moisture_state",
          physical_direction_field: "moisture_direction",
          state_precedes_direction_for_affinity: true,
        },
        score_policy: "calibrated_load_anchors_with_independent_pressure_concurrence",
        acute_score_weights: ACUTE_SCORE_WEIGHTS,
        extreme_environment_floor: true,
        signal_thresholds: { stable_max_exclusive: 4, care_max_exclusive: 7 },
      },
      normalized_constitution: profile,
      continuous_axes: profile.axes,
      material_scores: profile.material_scores,
      normalized_material_scores: profile.normalized_material_scores,
      manifestation,
      exact_affinity_weights: affinities,
      affinity_trace: affinityProfile.trace,
      ...(Object.keys(appliedCheckInWeights).length ? {
        check_in_feedback: { observed_days: checkInFeedback.observed_days, weights: appliedCheckInWeights },
      } : {}),
      weather_strengths: weather,
      event_effective_loads: eventLoads,
      effective_weather_groups: grouped,
      weather_load_groups: grouped,
      effective_channel_loads: buildLegacyEffectiveLoads(grouped),
      personal_channel_strengths: buildLegacyPersonalStrengths(weather, affinities, weatherStress),
      top_personal_channels: rankedGroups.slice(0, 3).map((item) => ({
        key: item.exact,
        event_key: item.event_key,
        value: item.effective_load,
      })),
      trigger_factors: triggerFactors,
      personal_secondary_trigger_exact: secondary?.exact || null,
      selected_channel_peak: selectedPeak,
      channel_peaks: weatherStress?.channel_peaks || null,
      reserve_scalar: scoreTrace.reserve_scalar_applied,
      score_trace: scoreTrace,
    },
  };
}

/**
 * Returns the same V2 constitution affinity used by the daily forecast, but
 * without depending on a particular day's weather. This is shared by the
 * constitution guide's "weather compatibility" section.
 */
export function buildConstitutionWeatherAffinityV2({ constitution } = {}) {
  const profile = normalizeConstitution(constitution);
  const steady = buildAffinities(profile, { pressure_direction: "steady" });
  const pressureDown = buildAffinities(profile, { pressure_direction: "down" });
  const pressureUp = buildAffinities(profile, { pressure_direction: "up" });

  return {
    model_version: RADAR_FORECAST_MODEL_VERSION,
    weights: {
      pressure_down: pressureDown.weights.pressure_shift,
      pressure_up: pressureUp.weights.pressure_shift,
      temp_shift: steady.weights.temperature_shift,
      cold: steady.weights.cold,
      heat: steady.weights.heat,
      damp: steady.weights.damp,
      dry: steady.weights.dry,
    },
    normalized_constitution: profile,
    trace: {
      pressure_down: pressureDown.trace.channels.pressure_shift,
      pressure_up: pressureUp.trace.channels.pressure_shift,
      temp_shift: steady.trace.channels.temperature_shift,
      cold: steady.trace.channels.cold,
      heat: steady.trace.channels.heat,
      damp: steady.trace.channels.damp,
      dry: steady.trace.channels.dry,
    },
  };
}

/**
 * Pressure is one kind of environmental shift in V2. Only the more relevant
 * presentation direction is shown, so rising and falling pressure cannot take
 * two of the three guide slots.
 */
export function rankConstitutionWeatherAffinityV2(weights = {}) {
  const pressureKey = finite(weights.pressure_up) > finite(weights.pressure_down)
    ? "pressure_up"
    : "pressure_down";
  return [pressureKey, ...STATIC_WEATHER_COMPATIBILITY_KEYS]
    .map((key) => ({ key, value: round3(clamp(weights[key], AFFINITY_MIN, AFFINITY_MAX)) }))
    .sort((a, b) => b.value - a.value);
}

function normalizeConstitution(constitution = {}) {
  const diagnosis = constitution?.diagnosis_result || {};
  const computed = constitution?.computed || constitution?.raw?.computed || diagnosis?.computed || {};
  const axes = computed?.axes || constitution?.axes || diagnosis?.axes || {};
  const split = computed?.split_scores || constitution?.split_scores || diagnosis?.split_scores || {};
  const env = computed?.env || constitution?.env || diagnosis?.env || {};
  const coreCode =
    diagnosis?.core_type || constitution?.core_code || constitution?.coreType || constitution?.core_type || null;
  const directMaterials = computed?.material_scores || constitution?.material_scores || diagnosis?.material_scores || {};
  const materialScores = {
    qi_deficiency: finite(directMaterials.qi_deficiency ?? split?.qi?.deficiency),
    qi_stagnation: finite(directMaterials.qi_stagnation ?? split?.qi?.stagnation),
    blood_deficiency: finite(directMaterials.blood_deficiency ?? split?.blood?.deficiency),
    blood_stasis: finite(directMaterials.blood_stasis ?? split?.blood?.stasis),
    fluid_deficiency: finite(directMaterials.fluid_deficiency ?? split?.fluid?.deficiency),
    fluid_damp: finite(directMaterials.fluid_damp ?? split?.fluid?.damp),
  };
  const scoreScale = computed?.score_scale || constitution?.score_scale || split?.scale || null;

  const fallbackLabels = extractSubLabels(
    diagnosis?.sub_risk_weights || constitution?.sub_labels || constitution?.subRiskWeights || []
  );
  const hasMaterialScores = Object.values(materialScores).some((value) => value > 0);
  if (!hasMaterialScores) {
    fallbackLabels.forEach((label, index) => {
      if (MATERIAL_KEYS.includes(label)) materialScores[label] = index === 0 ? 2.2 : 1.4;
    });
  }

  const yinYang = finiteOrNull(axes?.reaction_score ?? axes?.yin_yang_score) ?? (
    coreCode ? (String(coreCode).startsWith("brake") ? -0.6 : 0.6) : 0
  );
  const drive = finiteOrNull(axes?.reserve_score ?? axes?.drive_score) ?? coreDriveFallback(coreCode);
  const obstruction = finiteOrNull(axes?.obstruction_score) ?? obstructionFallback(materialScores);
  const sensitivity = clamp(finite(env?.sensitivity), 0, 3);
  const vectors = Array.isArray(env?.vectors)
    ? env.vectors.map((value) => String(value || "").trim()).filter(Boolean)
    : Array.isArray(constitution?.env_vectors)
      ? constitution.env_vectors
      : [];

  return {
    core_code: coreCode,
    sub_labels: fallbackLabels,
    axes: {
      reaction_score: clamp(yinYang, -1, 1),
      reserve_score: clamp(drive, -1, 1),
      yin_yang_score: clamp(yinYang, -1, 1),
      drive_score: clamp(drive, -1, 1),
      obstruction_score: clamp(obstruction, 0, 1),
      cold_score: clamp01(finite(axes?.cold_score)),
      heat_score: clamp01(finite(axes?.heat_score)),
      thermal_direction: clamp(finite(axes?.thermal_direction), -1, 1),
      thermal_mixed: Boolean(axes?.thermal_mixed),
      thermo_answer: String(axes?.thermo_answer || "neutral"),
    },
    env: { sensitivity, vectors },
    material_scores: materialScores,
    normalized_material_scores: Object.fromEntries(
      MATERIAL_KEYS.map((key) => [key, round3(
        scoreScale === "0_100"
          ? clamp01(materialScores[key] / 100)
          : saturatingMaterialScore(materialScores[key])
      )])
    ),
  };
}

function normalizeWeatherEvents(weatherStress) {
  const events = weatherStress?.event_strengths || {};
  return {
    pressure_shift: clamp01(events.pressure_shift ?? weatherStress?.pressure_shift_strength ?? Math.max(
      finite(weatherStress?.pressure_down_strength),
      finite(weatherStress?.pressure_up_strength)
    )),
    temperature_shift: clamp01(events.temperature_shift ?? weatherStress?.temperature_shift_strength),
    cold: clamp01(events.cold ?? weatherStress?.cold_strength),
    heat: clamp01(events.heat ?? weatherStress?.heat_strength),
    damp: clamp01(events.damp ?? weatherStress?.damp_strength),
    dry: clamp01(events.dry ?? weatherStress?.dry_strength),
  };
}

function buildAffinities(profile, weatherStress) {
  const raw = Object.fromEntries(WEATHER_EVENT_KEYS.map((key) => [key, AFFINITY_BASE]));
  const trace = Object.fromEntries(
    WEATHER_EVENT_KEYS.map((key) => [key, { base: AFFINITY_BASE }])
  );
  const add = (key, source, value) => {
    const delta = Math.max(0, finite(value));
    if (!raw[key] || delta <= 0) return;
    raw[key] += delta;
    trace[key][source] = round3((trace[key][source] || 0) + delta);
  };

  // A direct answer that weather affects the user raises every channel
  // modestly. The selected trigger answers below remain channel-specific.
  const sensitivity = clamp(profile.env.sensitivity / 3, 0, 1);
  WEATHER_EVENT_KEYS.forEach((key) => add(key, "environment_sensitivity", sensitivity * 0.1));

  const vectors = new Set(profile.env.vectors);
  if (vectors.has("pressure_shift")) add("pressure_shift", "self_reported_trigger", 0.18);
  if (vectors.has("temp_swing")) add("temperature_shift", "self_reported_trigger", 0.16);
  if (vectors.has("humidity_up")) add("damp", "self_reported_trigger", 0.18);
  if (vectors.has("dryness_up")) add("dry", "self_reported_trigger", 0.18);
  if (vectors.has("wind_strong")) add("pressure_shift", "self_reported_wind", 0.05);

  // The user's explicit hot/cold answer is stronger than the summarized
  // accelerator/brake prior and is never cancelled by the core type.
  const thermo = profile.axes.thermo_answer;
  const hasIndependentThermalScores = profile.axes.cold_score > 0 || profile.axes.heat_score > 0;
  if (hasIndependentThermalScores) {
    add("cold", "cold_score", profile.axes.cold_score * 0.18);
    add("heat", "heat_score", profile.axes.heat_score * 0.18);
  } else {
    if (thermo === "cold") add("cold", "thermo_answer", 0.18);
    if (thermo === "heat") add("heat", "thermo_answer", 0.18);
    if (thermo === "mixed") {
      add("cold", "thermo_answer_mixed", 0.12);
      add("heat", "thermo_answer_mixed", 0.12);
    }
  }

  Object.entries(MATERIAL_AFFINITY_WEIGHTS).forEach(([weatherKey, materialWeights]) => {
    Object.entries(materialWeights).forEach(([materialKey, weight]) => {
      const normalized = clamp01(profile.normalized_material_scores[materialKey]);
      add(weatherKey, `material_${materialKey}`, normalized * weight);
    });
  });

  const yy = profile.axes.yin_yang_score;
  add("heat", "reaction_axis", Math.max(0, yy) * 0.05);
  add("dry", "reaction_axis", Math.max(0, yy) * 0.04);
  add("cold", "reaction_axis", Math.max(0, -yy) * 0.05);
  add("damp", "reaction_axis", Math.max(0, -yy) * 0.04);

  // Pressure direction remains secondary. The opposite direction is not
  // penalized, so both reaction styles still respond to a large shift.
  const pressureDirection = weatherStress?.pressure_direction;
  if (pressureDirection === "up") add("pressure_shift", "pressure_direction_match", Math.max(0, yy) * 0.06);
  else if (pressureDirection === "down") add("pressure_shift", "pressure_direction_match", Math.max(0, -yy) * 0.06);
  else if (pressureDirection === "mixed") add("pressure_shift", "pressure_direction_match", Math.abs(yy) * 0.03);

  const weights = Object.fromEntries(
    WEATHER_EVENT_KEYS.map((key) => {
      const finalValue = round3(clamp(raw[key], AFFINITY_MIN, AFFINITY_MAX));
      trace[key].raw_total = round3(raw[key]);
      trace[key].final_weight = finalValue;
      return [key, finalValue];
    })
  );

  return {
    weights,
    trace: {
      hierarchy: ["direct_answers", "six_material_scores", "reaction_axis_secondary"],
      channels: trace,
    },
  };
}

function buildNeutralAffinities(value) {
  const weight = round3(clamp(value, AFFINITY_MIN, AFFINITY_MAX));
  const channels = Object.fromEntries(WEATHER_EVENT_KEYS.map((key) => [key, {
    base: weight,
    public_neutral_reference: weight,
    raw_total: weight,
    final_weight: weight,
  }]));
  return {
    weights: Object.fromEntries(WEATHER_EVENT_KEYS.map((key) => [key, weight])),
    trace: {
      hierarchy: ["public_neutral_reference"],
      channels,
    },
  };
}

function buildEventLoads(weather, affinities) {
  return Object.fromEntries(Object.keys(weather).map((key) => {
    const multiplier = UNIVERSAL_SHARE + PERSONAL_SHARE * clamp01(affinities[key]);
    return [key, round3(clamp01(weather[key] * multiplier))];
  }));
}

function buildGroupedLoads({ eventLoads, weather, affinities, weatherStress, moistureShiftBonus = 0 }) {
  const pressurePresentationDirection =
    weatherStress?.pressure_presentation_direction || weatherStress?.pressure_direction;
  const pressureExact = pressurePresentationDirection === "up" ? "pressure_up" : "pressure_down";
  const temperatureChoice = pickChoice(["temperature_shift", "cold", "heat"], eventLoads);
  const moistureAbsoluteChoice = pickChoice(["damp", "dry"], eventLoads);
  const moistureDirection = weatherStress?.moisture_direction || "steady";
  const moisturePresentationDirection = resolvePresentationDirection({
    direction: moistureDirection,
    dominantDirection: weatherStress?.meta?.moisture?.dominant_direction,
    fallbackDirection: moistureAbsoluteChoice === "dry" ? "down" : "up",
  });
  const moistureShiftExact = resolveMoistureShiftExact({
    weatherStress,
    fallbackExact: moistureAbsoluteChoice,
    presentationDirection: moisturePresentationDirection,
  });
  const moistureShiftStrength = clamp01(weatherStress?.moisture_shift_strength);
  const moistureShiftAffinity = clamp((affinities?.[moistureShiftExact] || 0) + moistureShiftBonus, AFFINITY_MIN, AFFINITY_MAX);
  const moistureShiftLoad = buildSingleEventLoad(
    moistureShiftStrength,
    moistureShiftAffinity
  );
  const moistureUsesShift =
    moistureShiftLoad > Number(eventLoads?.[moistureAbsoluteChoice] || 0);
  const moistureChoice = moistureUsesShift ? moistureShiftExact : moistureAbsoluteChoice;

  return {
    pressure: buildGroup({
      group: "pressure",
      eventKey: "pressure_shift",
      exact: pressureExact,
      direction: weatherStress?.pressure_direction || "steady",
      eventLoads,
      weather,
      affinities,
    }),
    temperature: buildGroup({
      group: "temperature",
      eventKey: temperatureChoice,
      exact: temperatureChoice === "temperature_shift" ? "temp_shift" : temperatureChoice,
      direction: temperatureChoice === "temperature_shift"
        ? weatherStress?.temperature_direction || "change"
        : temperatureChoice === "cold" ? "down" : "up",
      eventLoads,
      weather,
      affinities,
    }),
    moisture: buildGroup({
      group: "moisture",
      eventKey: moistureUsesShift ? "moisture_shift" : moistureChoice,
      exact: moistureChoice,
      direction: moistureUsesShift
        ? moistureDirection
        : moistureChoice === "dry" ? "down" : "up",
      eventLoads,
      weather,
      affinities,
      effectiveLoad: moistureUsesShift ? moistureShiftLoad : null,
      weatherStrength: moistureUsesShift ? moistureShiftStrength : null,
      affinityWeight: moistureUsesShift ? moistureShiftAffinity : null,
      loadSource: moistureUsesShift ? "change" : "absolute",
    }),
  };
}

function buildGroup({
  group,
  eventKey,
  exact,
  direction,
  eventLoads,
  weather,
  affinities,
  effectiveLoad = null,
  weatherStrength = null,
  affinityWeight = null,
  loadSource = null,
}) {
  return {
    group,
    event_key: eventKey,
    exact,
    direction,
    load_source: loadSource || (
      ["pressure_shift", "temperature_shift", "moisture_shift"].includes(eventKey)
        ? "change"
        : "absolute"
    ),
    effective_load: round3(effectiveLoad ?? eventLoads[eventKey] ?? 0),
    weather_strength: round3(weatherStrength ?? weather[eventKey] ?? 0),
    affinity_weight: round3(affinityWeight ?? affinities[eventKey] ?? 0),
  };
}

function addPersonalLoads(grouped, reserveScalar, weatherStress) {
  return Object.fromEntries(Object.entries(grouped).map(([key, group]) => {
    const personalLoad = clamp01(Number(group?.effective_load || 0) * clamp(reserveScalar, RESERVE_MIN, RESERVE_MAX));
    const peak = getGroupPeak(weatherStress, group);
    return [key, {
      ...group,
      personal_load: round3(personalLoad),
      display_load: round3(personalLoad),
      reserve_scalar: round3(clamp(reserveScalar, RESERVE_MIN, RESERVE_MAX)),
      peak_start: peak?.start || null,
      peak_end: peak?.end || null,
      peak_direction: peak?.direction || null,
      attention_direction: peak?.direction || null,
    }];
  }));
}

function attachBodyResponseToGroups(grouped, responseDirection) {
  return Object.fromEntries(Object.entries(grouped || {}).map(([key, group]) => [key, {
    ...group,
    response_direction: group?.group === "pressure" ? responseDirection : null,
    body_response_key: group?.group === "pressure"
      ? `pressure_${responseDirection || "balanced"}`
      : group?.exact || null,
  }]));
}

function buildTriggerFactors(rankedGroups, weatherStress, pressureResponseDirection) {
  const top = rankedGroups[0];
  if (!top || top.effective_load <= 0.05) return [];
  const factors = [decorateFactor(top, "primary", weatherStress, pressureResponseDirection)];
  const second = rankedGroups[1];
  if (
    second &&
    second.effective_load >= SECONDARY_MIN_LOAD &&
    second.effective_load >= top.effective_load * SECONDARY_MIN_RATIO
  ) {
    factors.push(decorateFactor(second, "secondary", weatherStress, pressureResponseDirection));
  }
  return factors;
}

function decorateFactor(group, role, weatherStress, pressureResponseDirection) {
  const compat = exactToCompat(group.exact, group.direction);
  return {
    key: group.exact,
    exact: group.exact,
    event_key: group.event_key,
    weather_group: group.group,
    role,
    direction: group.direction,
    physical_direction: group.direction,
    response_direction: group.group === "pressure" ? pressureResponseDirection : null,
    body_response_key: group.group === "pressure"
      ? `pressure_${pressureResponseDirection || "balanced"}`
      : group.exact,
    main_trigger: compat.main_trigger,
    trigger_dir: compat.trigger_dir,
    effective_load: round2(group.effective_load),
    weather_strength: round2(group.weather_strength),
    affinity_weight: round2(group.affinity_weight),
    load_source: group.load_source || null,
    peak_direction: group.peak_direction || null,
    attention_direction: group.attention_direction || group.peak_direction || null,
    peak_start: group.peak_start || null,
    peak_end: group.peak_end || null,
    peakStart: group.peak_start || null,
    peakEnd: group.peak_end || null,
  };
}

function computeScore({ rankedGroups, eventLoads, weather, affinities, reserveScalar, weatherStress, moistureShiftBonus }) {
  const appliedReserve = clamp(reserveScalar, RESERVE_MIN, RESERVE_MAX);
  const moistureDirection = weatherStress?.moisture_direction || weatherStress?.meta?.moisture?.direction || "steady";
  const moisturePresentationDirection = resolvePresentationDirection({
    direction: moistureDirection,
    dominantDirection: weatherStress?.meta?.moisture?.dominant_direction,
    fallbackDirection: "up",
  });
  const moistureAffinityKey = resolveMoistureShiftExact({
    weatherStress,
    fallbackExact: moisturePresentationDirection === "down" ? "dry" : "damp",
    presentationDirection: moisturePresentationDirection,
  });
  const moistureShiftLoad = buildSingleEventLoad(
    weatherStress?.moisture_shift_strength,
    clamp((affinities?.[moistureAffinityKey] || 0) + moistureShiftBonus, AFFINITY_MIN, AFFINITY_MAX)
  );

  const acuteLoads = [
    {
      group: "pressure",
      event_key: "pressure_shift",
      load: eventLoads.pressure_shift || 0,
      raw_strength: weather.pressure_shift || 0,
    },
    {
      group: "temperature",
      event_key: "temperature_shift",
      load: eventLoads.temperature_shift || 0,
      raw_strength: weather.temperature_shift || 0,
    },
    {
      group: "moisture",
      event_key: "moisture_shift",
      load: moistureShiftLoad,
      raw_strength: clamp01(weatherStress?.moisture_shift_strength),
    },
  ].sort((a, b) => b.load - a.load);

  const groupDetails = Object.fromEntries(rankedGroups.map((entry) => [entry.group, entry]));
  const contributions = acuteLoads.map((entry, index) => {
    const baseWeight = ACUTE_SCORE_WEIGHTS[index] || 0;
    return {
      ...(groupDetails[entry.group] || {}),
      group: entry.group,
      score_event_key: entry.event_key,
      score_load: round3(entry.load),
      raw_change_strength: round3(entry.raw_strength),
      rank: index + 1,
      base_weight: baseWeight,
      contribution: round2(entry.load * baseWeight),
    };
  });
  const acuteBase = acuteLoads.reduce(
    (sum, entry, index) => sum + entry.load * (ACUTE_SCORE_WEIGHTS[index] || 0),
    0
  );
  const acuteAfterReserve = acuteBase * appliedReserve;
  const strongAcuteBonus = (acuteLoads[0]?.raw_strength || 0) >= 0.9 ? 0.25 : 0;
  const secondAcuteBonus = (acuteLoads[1]?.load || 0) >= 0.55 ? 0.4 : 0;
  const thirdAcuteBonus = (acuteLoads[2]?.load || 0) >= 0.5 ? 0.2 : 0;
  const acuteScore = acuteAfterReserve + strongAcuteBonus + secondAcuteBonus + thirdAcuteBonus;

  const personalTemperatureAbsolute = Math.max(eventLoads.heat || 0, eventLoads.cold || 0);
  const personalMoistureAbsolute = Math.max(eventLoads.damp || 0, eventLoads.dry || 0);
  const rawTemperatureAbsolute = Math.max(weather.heat || 0, weather.cold || 0);
  const rawMoistureAbsolute = Math.max(weather.damp || 0, weather.dry || 0);
  const personalAbsoluteLoad = combineThermalEnvironmentLoad(
    personalTemperatureAbsolute,
    personalMoistureAbsolute
  );
  const rawAbsoluteLoad = combineThermalEnvironmentLoad(
    rawTemperatureAbsolute,
    rawMoistureAbsolute
  );
  const personalAbsoluteScore = PERSONAL_ABSOLUTE_SCORE_MAX
    * Math.pow(personalAbsoluteLoad, 1.2)
    * appliedReserve;
  const universalExtremeFloor = buildUniversalExtremeFloor(rawAbsoluteLoad);
  const criticalExtremeBonus = buildCriticalExtremeBonus(weather);
  const absoluteScore = Math.max(personalAbsoluteScore, universalExtremeFloor) + criticalExtremeBonus;

  // Pressure is independent of the combined thermal/moisture burden.
  const pressureScore = (eventLoads.pressure_shift || 0) * ACUTE_SCORE_WEIGHTS[0] * appliedReserve;
  const concurrenceBonus = Math.min(pressureScore, absoluteScore) * 0.22;
  const rawScore = Math.max(acuteScore, absoluteScore) + concurrenceBonus;
  const calibrated = rawScore <= 7 ? rawScore : 7 + 3 * (1 - Math.exp(-(rawScore - 7) / 3));
  const final = clamp(Math.max(calibrated, universalExtremeFloor + criticalExtremeBonus), 0, 10);

  return {
    final_score_0_10: round1(final),
    base_score_before_reserve: round2(acuteBase),
    reserve_scalar_applied: round3(appliedReserve),
    score_after_reserve: round2(acuteAfterReserve),
    weather_group_contributions: contributions,
    score_components: {
      acute_change_score: round2(acuteScore),
      absolute_environment_score: round2(absoluteScore),
      personal_absolute_environment_score: round2(personalAbsoluteScore),
      universal_extreme_floor: round2(universalExtremeFloor),
      personal_absolute_environment_load: round3(personalAbsoluteLoad),
      raw_absolute_environment_load: round3(rawAbsoluteLoad),
      moisture_shift_load: round3(moistureShiftLoad),
      concurrence_bonus: round2(concurrenceBonus),
      raw_score_before_upper_curve: round2(rawScore),
      upper_curve: "7 + 3 * (1 - exp(-(raw - 7) / 3)) above 7; independent extreme floor",
      final_policy: "max_acute_or_absolute_plus_independent_pressure_concurrence",
    },
    bonuses: {
      strong_acute_change: strongAcuteBonus,
      second_acute_change: secondAcuteBonus,
      third_acute_change: thirdAcuteBonus,
      critical_extreme_environment: criticalExtremeBonus,
      acute_absolute_concurrence: round2(concurrenceBonus),
    },
  };
}

function buildSingleEventLoad(strength, affinity) {
  const multiplier = UNIVERSAL_SHARE + PERSONAL_SHARE * clamp01(affinity);
  return round3(clamp01(clamp01(strength) * multiplier));
}

function combineThermalEnvironmentLoad(temperatureLoad, moistureLoad) {
  const temperature = clamp01(temperatureLoad);
  const moisture = clamp01(moistureLoad);
  return clamp01(Math.max(temperature, moisture * 0.75) + Math.min(temperature, moisture) * 0.2);
}

function buildUniversalExtremeFloor(rawAbsoluteLoad) {
  return 9.7 * Math.pow(clamp01(rawAbsoluteLoad), 3);
}

function buildCriticalExtremeBonus(weather) {
  const heat = clamp01(weather?.heat);
  const cold = clamp01(weather?.cold);
  const damp = clamp01(weather?.damp);
  const dry = clamp01(weather?.dry);
  if (heat >= 0.98 || cold >= 0.98) return 0.3;
  if ((heat >= 0.9 && damp >= 0.85) || (cold >= 0.9 && dry >= 0.85)) return 0.25;
  return 0;
}

function buildReserveScalar(profile) {
  return 1 - profile.axes.reserve_score * 0.1;
}

function buildManifestationProfile(profile) {
  const yy = profile.axes.reaction_score;
  const reactionDirection = yy >= 0 ? "accel" : "brake";
  const ranked = Object.entries(profile.normalized_material_scores)
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value);
  return {
    reaction_direction: reactionDirection,
    reaction_axis_score: round3(yy),
    obstruction_score: round3(profile.axes.obstruction_score),
    reserve_score: round3(profile.axes.reserve_score),
    material_ranking: ranked,
    material_scores: profile.normalized_material_scores,
  };
}

function buildLegacyEffectiveLoads(grouped) {
  const out = { pressure_down: 0, pressure_up: 0, cold: 0, heat: 0, damp: 0, dry: 0, temp_shift: 0 };
  Object.values(grouped).forEach((group) => {
    if (out[group.exact] != null) out[group.exact] = group.effective_load;
  });
  return out;
}

function buildLegacyPersonalStrengths(weather, affinities, weatherStress) {
  const pressure = round2(weather.pressure_shift * affinities.pressure_shift);
  const pressureUp = (
    weatherStress?.pressure_presentation_direction || weatherStress?.pressure_direction
  ) === "up" ? pressure : 0;
  const pressureDown = pressureUp ? 0 : pressure;
  return {
    pressure_down: pressureDown,
    pressure_up: pressureUp,
    temp_shift: round2(weather.temperature_shift * affinities.temperature_shift),
    cold: round2(weather.cold * affinities.cold),
    heat: round2(weather.heat * affinities.heat),
    damp: round2(weather.damp * affinities.damp),
    dry: round2(weather.dry * affinities.dry),
  };
}

function pickChoice(keys, values) {
  return keys.slice().sort((a, b) => Number(values?.[b] || 0) - Number(values?.[a] || 0))[0];
}

function resolvePresentationDirection({
  direction,
  dominantDirection = null,
  fallbackDirection = "up",
}) {
  if (direction === "up" || direction === "down") return direction;
  if (dominantDirection === "up" || dominantDirection === "down") return dominantDirection;
  return fallbackDirection;
}

function resolveMoistureShiftExact({
  weatherStress,
  fallbackExact = "damp",
  presentationDirection = null,
}) {
  const moisture = weatherStress?.meta?.moisture || {};
  const state = weatherStress?.moisture_state || moisture?.state || "neutral";

  // The absolute water environment selects the body affinity whenever the
  // target day remains clearly on one side of the comfort band. Change
  // direction is retained for peak timing and physical explanation, but must
  // not turn "damp but falling" into dryness (or vice versa).
  if (state === "damp") return "damp";
  if (state === "dry") return "dry";

  const direction = resolvePresentationDirection({
    direction: weatherStress?.moisture_direction || moisture?.direction,
    dominantDirection: moisture?.dominant_direction,
    fallbackDirection: presentationDirection || (fallbackExact === "dry" ? "down" : "up"),
  });
  const departure = Number(moisture?.comfort_departure_strength || 0);
  const relief = Number(moisture?.comfort_relief_strength || 0);
  const rawShift = Number(moisture?.raw_shift_strength || 0);
  const departureDrivesLoad =
    departure > 0 &&
    departure >= rawShift * MOISTURE_RELIEF_TRANSITION_SHARE;

  if (departureDrivesLoad) return direction === "down" ? "dry" : "damp";
  if (relief > departure) {
    // 中間帯へ戻る動きは、行き先を反対側の負荷と誤表示せず、
    // 戻る前にいた水分環境側へ含める。
    return direction === "down" ? "damp" : "dry";
  }
  return fallbackExact === "dry" ? "dry" : "damp";
}

function peakStrength(peak) {
  const strength = Number(peak?.strength);
  return Number.isFinite(strength) ? strength : null;
}

function chooseDirectionalPeak({
  peaks,
  direction,
  upKey,
  downKey,
  fallbackKey,
  fallbackDirection,
}) {
  if (direction === "up") {
    return { ...(peaks?.[upKey] || peaks?.[fallbackKey] || {}), direction: "up" };
  }
  if (direction === "down") {
    return { ...(peaks?.[downKey] || peaks?.[fallbackKey] || {}), direction: "down" };
  }

  const upPeak = peaks?.[upKey] || null;
  const downPeak = peaks?.[downKey] || null;
  const upStrength = peakStrength(upPeak);
  const downStrength = peakStrength(downPeak);
  if (upStrength != null && downStrength != null && upStrength !== downStrength) {
    return upStrength > downStrength
      ? { ...upPeak, direction: "up" }
      : { ...downPeak, direction: "down" };
  }

  const resolvedFallbackDirection = fallbackDirection === "down" ? "down" : "up";
  const fallbackPeak =
    peaks?.[resolvedFallbackDirection === "up" ? upKey : downKey] ||
    peaks?.[fallbackKey] ||
    null;
  return fallbackPeak
    ? { ...fallbackPeak, direction: resolvedFallbackDirection }
    : { direction: direction === "mixed" ? "mixed" : resolvedFallbackDirection };
}

function getGroupPeak(weatherStress, group = {}) {
  const peaks = weatherStress?.channel_peaks || {};

  if (group.group === "pressure") {
    const fallbackDirection = group.exact === "pressure_up" ? "up" : "down";
    return chooseDirectionalPeak({
      peaks,
      direction: group.direction,
      upKey: "pressure_up",
      downKey: "pressure_down",
      fallbackKey: "pressure_shift",
      fallbackDirection,
    });
  }

  if (group.group === "temperature" && group.event_key === "temperature_shift") {
    // The attention window follows scored discomfort, including the small
    // transition allowance, rather than the larger raw up/down temperature delta.
    if (peaks.temp_shift?.direction) return peaks.temp_shift;
    const fallbackDirection = resolvePresentationDirection({
      direction: group.direction,
      dominantDirection: weatherStress?.meta?.temperature?.dominant_direction,
      fallbackDirection: "up",
    });
    return chooseDirectionalPeak({
      peaks,
      direction: group.direction,
      upKey: "temp_up",
      downKey: "temp_down",
      fallbackKey: "temp_shift",
      fallbackDirection,
    });
  }

  if (group.group === "moisture" && group.event_key === "moisture_shift") {
    const fallbackDirection = resolvePresentationDirection({
      direction: group.direction,
      dominantDirection: weatherStress?.meta?.moisture?.dominant_direction,
      fallbackDirection: group.exact === "dry" ? "down" : "up",
    });
    return chooseDirectionalPeak({
      peaks,
      direction: group.direction,
      upKey: "moisture_up",
      downKey: "moisture_down",
      fallbackKey: "moisture_shift",
      fallbackDirection,
    });
  }

  return peaks?.[group.exact] || null;
}

function emptyTriggerFactor() {
  return { exact: "none", direction: "none", physical_direction: "none", response_direction: null, body_response_key: null };
}

function exactToCompat(exact, direction) {
  if (exact === "pressure_down") return { main_trigger: "pressure", trigger_dir: "down" };
  if (exact === "pressure_up") return { main_trigger: "pressure", trigger_dir: "up" };
  if (exact === "temp_shift") return { main_trigger: "temp", trigger_dir: "change" };
  if (exact === "cold") return { main_trigger: "temp", trigger_dir: "down" };
  if (exact === "heat") return { main_trigger: "temp", trigger_dir: "up" };
  if (exact === "damp") return { main_trigger: "humidity", trigger_dir: "up" };
  if (exact === "dry") return { main_trigger: "humidity", trigger_dir: "down" };
  return { main_trigger: "weather", trigger_dir: "none" };
}

function extractSubLabels(source) {
  if (!Array.isArray(source)) return [];
  return source
    .map((entry, index) => typeof entry === "string"
      ? { label: entry, weight: 100 - index }
      : { label: String(entry?.label || "").trim(), weight: finite(entry?.weight) })
    .filter((entry) => entry.label)
    .sort((a, b) => b.weight - a.weight)
    .map((entry) => entry.label);
}

function coreDriveFallback(coreCode) {
  const code = String(coreCode || "");
  if (code.includes("batt_small")) return -0.6;
  if (code.includes("batt_large")) return 0.6;
  return 0;
}

function obstructionFallback(materialScores) {
  const total = finite(materialScores.qi_stagnation) + finite(materialScores.blood_stasis) + finite(materialScores.fluid_damp);
  return clamp(total / (total + 3), 0, 1);
}

function saturatingMaterialScore(value) {
  const score = Math.max(0, finite(value));
  return score / (score + 2.5);
}

export function forecastSignalFromScoreV2(score) {
  if (Number(score) >= 7) return 2;
  if (Number(score) >= 4) return 1;
  return 0;
}

function finite(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function finiteOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function clampInt(value, min, max) {
  return Math.round(clamp(value, min, max));
}

function round1(value) {
  return Math.round(finite(value) * 10) / 10;
}

function round2(value) {
  return Math.round(finite(value) * 100) / 100;
}

function round3(value) {
  return Math.round(finite(value) * 1000) / 1000;
}
