/**
 * Radar forecast weather model v2.
 *
 * The score is built from independent weather events instead of adding six
 * directions together:
 *   1. pressure change (direction is presentation/secondary context)
 *   2. temperature change and absolute heat/cold
 *   3. moisture environment based mainly on dew point / absolute humidity
 *
 * The returned legacy fields are intentionally kept so the existing care and
 * UI layers can continue to render old and new snapshots side by side.
 */

export const RADAR_WEATHER_MODEL_VERSION = "radar_weather_v2_2026-12-08_pressure_windows_dew_point";
export const RADAR_ENVIRONMENT_GUIDANCE_VERSION = 1;
export const ENVIRONMENT_CAUTION_LIMITS = { cold: 18, heat: 27, damp: 17, dry: 8 };
export const ENVIRONMENT_TIME_BANDS = ["未明", "午前", "午後", "夜"];

const HOUR_MS = 60 * 60 * 1000;

const PRESSURE_WINDOWS = [
  { hours: 3, threshold: 3.25, weight: 1 },
  { hours: 6, threshold: 5.25, weight: 1 },
  { hours: 12, threshold: 7.5, weight: 0.92 },
];

const PRESSURE_TIMELINE_WINDOWS = PRESSURE_WINDOWS.slice(0, 3);

const TEMPERATURE_WINDOWS = [
  { hours: 3, threshold: 3.5, weight: 1 },
  { hours: 6, threshold: 5.5, weight: 0.96 },
  { hours: 12, threshold: 8, weight: 0.86 },
  { hours: 24, threshold: 10, weight: 0.76 },
];

const TEMPERATURE_TIMELINE_WINDOWS = TEMPERATURE_WINDOWS.slice(0, 3);

const TEMPERATURE_COMFORT_WINDOWS = [
  { hours: 3, threshold: 0.34, weight: 1 },
  { hours: 6, threshold: 0.48, weight: 0.96 },
  { hours: 12, threshold: 0.68, weight: 0.88 },
  { hours: 24, threshold: 0.86, weight: 0.8 },
];

const TEMPERATURE_COMFORT_TIMELINE_WINDOWS = TEMPERATURE_COMFORT_WINDOWS.slice(0, 3);

const MOISTURE_WINDOWS = [
  { hours: 6, threshold: 3.2, weight: 1 },
  { hours: 12, threshold: 4.5, weight: 0.9 },
  { hours: 24, threshold: 6, weight: 0.8 },
];

const MOISTURE_COMFORT_WINDOWS = [
  { hours: 6, threshold: 0.34, weight: 1 },
  { hours: 12, threshold: 0.5, weight: 0.9 },
  { hours: 24, threshold: 0.7, weight: 0.8 },
];

const MOISTURE_TIMELINE_WINDOWS = MOISTURE_WINDOWS;
const MOISTURE_COMFORT_TIMELINE_WINDOWS = MOISTURE_COMFORT_WINDOWS;

const TEMPERATURE_NEUTRAL_MIN_C = 18;
const TEMPERATURE_NEUTRAL_MAX_C = 27;
const MOISTURE_NEUTRAL_MIN_GM3 = 8;
const MOISTURE_NEUTRAL_MAX_GM3 = 14;
const RELIEF_TRANSITION_SHARE = 0.22;
const MOISTURE_RELIEF_TRANSITION_SHARE = 0.2;

const EVENT_KEYS = ["pressure_shift", "temperature_shift", "cold", "heat", "damp", "dry"];

// Product load anchors: threshold = 0.65; stronger events approach 1 smoothly.
// These anchors are not probabilities or clinically validated symptom thresholds.
function changeLoad(ratio) {
  const value = Math.max(0, Number(ratio) || 0);
  return value <= 1 ? value * 0.65 : 0.65 + 0.35 * (1 - Math.exp(-1.6 * (value - 1)));
}

export function buildWeatherStressV2({ points, previousNightBridgePoints = null }) {
  const dayPoints = preparePoints(points);
  if (!dayPoints.length) throw new Error("buildWeatherStressV2: points is empty");

  const bridgePoints = preparePoints(previousNightBridgePoints);
  const timelineContext = bridgePoints.length
    ? mergeByTimestamp([...bridgePoints, ...dayPoints])
    : dayPoints;

  const day = analyzeDataset(dayPoints);
  const bridge = bridgePoints.length >= 2 ? analyzeDataset(bridgePoints) : null;
  const eventStrengths = mergeBridgeStrengths(day.event_strengths, bridge?.event_strengths);
  const moistureShiftStrength = mergeSingleStrength(
    day.moisture.shift_strength,
    bridge?.moisture?.shift_strength
  );

  // Include cross-midnight changes only when the interval ends on the target day.
  const firstTarget = toMs(dayPoints[0].ts);
  const pressureWindows = Object.fromEntries(["up", "down"].map(direction => [
    direction, rollingDirection(timelineContext, "pressure_hpa", direction, PRESSURE_WINDOWS, { firstTarget }),
  ]));
  const { up, down } = pressureWindows;
  const pressure = summarizeDirectionalChange(up, down);
  const pressureWindowsSeparated = up.start != null && down.start != null
    && (toMs(up.end) <= toMs(down.start) || toMs(down.end) <= toMs(up.start));
  const pressureDirection = pressure.direction;
  const pressurePresentationDirection = pressure.direction === "steady" ? "steady" : pressure.dominant_direction;
  eventStrengths.pressure_shift = pressure.strength;
  const temperatureDirection = pickMergedDirection({
    dayDirection: day.temperature.direction,
    dayStrength: day.event_strengths.temperature_shift,
    bridgeDirection: bridge?.temperature?.direction,
    bridgeStrength: bridge?.event_strengths?.temperature_shift,
  });
  const moistureDirection = pickMergedDirection({
    dayDirection: day.moisture.direction,
    dayStrength: day.moisture.shift_strength,
    bridgeDirection: bridge?.moisture?.direction,
    bridgeStrength: bridge?.moisture?.shift_strength,
  });
  // State describes the target day's water environment. Direction separately
  // describes whether its water content is rising, falling or reversing.
  // Keeping them independent prevents an all-damp day from being presented as
  // dry merely because absolute humidity is temporarily falling.
  const moistureState = day.moisture.state;

  const timeline = dayPoints.map((point) => buildTimelineRow(point, timelineContext));
  const fullDayPeak = findPeakWindow(timeline);
  const activePeak = findPeakWindow(
    timeline.filter((row) => {
      const hour = jstHour(row.ts);
      return hour >= 6 && hour < 22;
    }),
    fullDayPeak
  );
  const channelPeaks = buildChannelPeaks(timeline, activePeak);
  const environmentalCautions = buildEnvironmentalCautions(day.temperature, dayPoints);

  for (const [direction, window] of Object.entries(pressureWindows)) {
    channelPeaks[`pressure_${direction}`] = window.start ? {
      start: timeLabel(window.start), end: timeLabel(window.end), strength: round3(window.strength), direction,
    } : null;
  }
  channelPeaks.pressure_shift = channelPeaks[`pressure_${pressurePresentationDirection}`];

  const weatherMainEvent = pickTopEvent(eventStrengths);
  const weatherMainExact = eventToPresentationExact({
    eventKey: weatherMainEvent,
    pressureDirection: pressurePresentationDirection,
    temperatureDirection,
    eventStrengths,
  });
  const compat = exactToCompat(weatherMainExact, {
    pressureDirection,
    temperatureDirection,
  });

  // Legacy directional fields show the direction but never duplicate the same
  // pressure event. Mixed days use the larger observed direction for display.
  const pressureDownStrength = pressure.down_strength;
  const pressureUpStrength = pressure.up_strength;
  const channelStrengths = {
    pressure_down: round3(pressureDownStrength),
    pressure_up: round3(pressureUpStrength),
    cold: round3(eventStrengths.cold),
    heat: round3(eventStrengths.heat),
    damp: round3(eventStrengths.damp),
    dry: round3(eventStrengths.dry),
    temp_shift: round3(eventStrengths.temperature_shift),
  };

  return {
    model_version: RADAR_WEATHER_MODEL_VERSION,
    pressure_shift_strength: round3(eventStrengths.pressure_shift),
    pressure_direction: pressureDirection,
    pressure_presentation_direction: pressurePresentationDirection,
    pressure_reversal: pressure.reversal,
    pressure_windows_separated: pressureWindowsSeparated,
    temperature_shift_strength: round3(eventStrengths.temperature_shift),
    temperature_direction: temperatureDirection,
    moisture_shift_strength: round3(moistureShiftStrength),
    moisture_direction: moistureDirection,
    moisture_state: moistureState,
    environmental_cautions: environmentalCautions,
    pressure_down_strength: round3(pressureDownStrength),
    pressure_up_strength: round3(pressureUpStrength),
    cold_strength: round3(eventStrengths.cold),
    heat_strength: round3(eventStrengths.heat),
    damp_strength: round3(eventStrengths.damp),
    dry_strength: round3(eventStrengths.dry),
    event_strengths: roundMap(eventStrengths),
    channel_strengths: channelStrengths,
    channel_peaks: channelPeaks,
    weather_main_event: weatherMainEvent,
    weather_main_trigger_exact: weatherMainExact,
    main_trigger_exact: weatherMainExact,
    main_trigger: compat.main_trigger,
    trigger_dir: compat.trigger_dir,
    full_day_peak_start: fullDayPeak.start,
    full_day_peak_end: fullDayPeak.end,
    active_peak_start: activePeak.start,
    active_peak_end: activePeak.end,
    peak_start: activePeak.start,
    peak_end: activePeak.end,
    timeline,
    meta: {
      extraction_version: RADAR_WEATHER_MODEL_VERSION,
      event_group_policy: "pressure_once_temperature_max_moisture_max",
      point_count: dayPoints.length,
      context_point_count: timelineContext.length,
      pressure: day.pressure,
      temperature: day.temperature,
      moisture: day.moisture,
      event_strengths: roundMap(eventStrengths),
      day_only_event_strengths: roundMap(day.event_strengths),
      night_bridge: {
        applied: Boolean(bridge),
        point_count: bridgePoints.length,
        event_strengths: roundMap(bridge?.event_strengths || emptyEvents()),
        moisture_shift_strength: round3(bridge?.moisture?.shift_strength || 0),
        moisture_state: bridge?.moisture?.state || null,
      },
      full_day_peak: fullDayPeak,
      active_peak: activePeak,
      channel_peaks: channelPeaks,
      extreme_environment: {
        independent_from_yuragi_score: true,
        official_alert: false,
        source: "radar_absolute_temperature_v1",
        cautions: environmentalCautions,
      },
      timeline_sample: timeline.slice(0, 6),
    },
  };
}

const ENVIRONMENT_LABELS = {
  heat: "暑さ", cold: "寒さ", damp: "湿気", dry: "乾燥",
  humid_heat: "蒸し暑さ", cold_dry: "寒さと乾燥", cold_damp: "寒さと湿気", heat_dry: "暑さと乾燥",
};
export const ENVIRONMENT_COMBINATIONS = {
  "heat+damp": "humid_heat", "cold+dry": "cold_dry", "cold+damp": "cold_damp", "heat+dry": "heat_dry",
};

function classifyEnvironment(point) {
  const { temp_c: temp, dew_point_c: dew } = point;
  const { heat, cold, damp, dry } = ENVIRONMENT_CAUTION_LIMITS;
  const thermal = !isNumber(temp) ? null : temp > heat ? "heat" : temp < cold ? "cold" : null;
  const moisture = !isNumber(dew) ? null : dew > damp ? "damp" : dew < dry ? "dry" : null;
  const factors = [thermal, moisture].filter(Boolean);
  return { key: ENVIRONMENT_COMBINATIONS[factors.join("+")] || factors[0], factors };
}

function summarizeEnvironmentPeriod(rows, cadence) {
  const start = rows[0].ts;
  const end = rows.at(-1).ts;
  const startHour = jstHour(start);
  const endHour = jstHour(end);
  const coarse = cadence >= 6;
  const fullDay = startHour < cadence && endHour >= 24 - cadence && rows.length >= 24 / cadence;
  const hours = (toMs(end) - toMs(start)) / HOUR_MS + cadence;
  const scene = fullDay || hours >= 10 ? "long"
    : endHour < 6 || startHour >= 21 ? "sleep"
    : startHour < 9 && endHour < 11 ? "morning"
    : endHour >= 18 && startHour >= 15 ? "evening"
    : "day";
  const tempMin = minOf(rows, "temp_c");
  const tempMax = maxOf(rows, "temp_c");
  const dewMin = minOf(rows, "dew_point_c");
  const dewMax = maxOf(rows, "dew_point_c");
  const { heat, cold, damp, dry } = ENVIRONMENT_CAUTION_LIMITS;
  const strength = Math.max(0,
    (tempMax ?? heat) - heat, cold - (tempMin ?? cold), (dewMax ?? damp) - damp, dry - (dewMin ?? dry),
  );
  const band = ts => ENVIRONMENT_TIME_BANDS[Math.floor(jstHour(ts) / 6)];
  const from = coarse ? band(start) : timeLabel(start);
  const to = coarse ? band(end) : timeLabel(end);
  return {
    time: from === to ? `${from}ごろ` : `${from}〜${to}`,
    full_day: fullDay,
    hours,
    scene,
    temp_min_c: tempMin,
    temp_max_c: tempMax,
    dew_min_c: dewMin,
    dew_max_c: dewMax,
    strength: round3(strength),
  };
}

const THERMAL_ADVICE = {
  cold: {
    sleep: "寝る前に室温と寝具を確認し、起きたときに使える上着を手元に置きましょう。",
    morning: "起きてすぐや朝に外へ出るときは、着替えや上着で冷えに備えましょう。",
    day: "外で過ごすなら脱ぎ着しやすい服にし、長くとどまるときは暖かい場所で休みましょう。",
    evening: "帰宅後や就寝前は、室温や寝具を調節して冷えに備えましょう。",
    long: "室内外を行き来するときに調節できる服装にし、長く過ごす場所の室温を確認しましょう。",
  },
  heat: {
    sleep: "寝る前や起きたときは室温を確認し、暑ければ冷房などで調節しましょう。",
    morning: "朝の外出前に、飲み物と途中で涼める場所を確保しておきましょう。",
    day: "外での用事は涼しい時間に動かせるか確認し、途中で涼める場所を決めておきましょう。",
    evening: "夕方も暑さが残る時間は、移動の途中で涼める場所を選びましょう。帰宅後は室温を確認しましょう。",
    long: "外での予定を調整し、こまめに涼しい場所で休める一日にしましょう。",
  },
};

function environmentAdvice(key, period) {
  const { scene } = period;
  if (key === "heat") {
    return period.temp_max_c >= 32 && scene === "day"
      ? "日中に外で過ごす予定は涼しい時間に移せるか確認し、移動時は日陰や冷房のある場所で休めるようにしましょう。"
      : THERMAL_ADVICE.heat[scene];
  }
  if (key === "cold") {
    return period.temp_min_c <= 10 && scene === "morning"
      ? "起床前後の室温を確かめ、外へ出るなら首元や手足を冷やしにくい服装で出かけましょう。"
      : THERMAL_ADVICE.cold[scene];
  }
  if (key === "humid_heat") {
    return scene === "sleep" || scene === "evening"
      ? "休む場所の室温と湿度を確認し、蒸し暑く感じる場合は冷房などで調節しましょう。"
      : "汗で蒸れやすい時間に外で過ごすなら、風通しのよい服を選び、途中で涼しい場所で休みましょう。";
  }
  if (key === "cold_damp") {
    return scene === "morning" || scene === "sleep"
      ? "起床前後は冷えに備え、室内に結露がある場合は温度を保てる範囲で湿気を調節しましょう。"
      : "冷えに備え、衣類が湿ったら乾いたものに替えられるようにしましょう。室内は温度を見ながら必要に応じて湿気を調節しましょう。";
  }
  if (key === "cold_dry") {
    if (scene === "sleep" || scene === "evening") {
      return "就寝前に室温を確認しましょう。暖房を使って目や喉が乾く場合は、室内の湿度も確認しましょう。";
    }
    if (scene === "morning") {
      return "起きたら室温を確かめ、朝に外へ出るなら冷えに備えましょう。喉が乾くときに飲めるものも用意しておきましょう。";
    }
    return "脱ぎ着しやすい服装で冷えに備えましょう。暖房のある場所では、乾きが気になったら室内の湿度を確認しましょう。";
  }
  if (key === "heat_dry") {
    return THERMAL_ADVICE.heat[scene] + "喉が乾く前に飲めるよう、飲み物を用意しましょう。";
  }
  if (key === "damp") {
    return scene === "sleep" || scene === "morning"
      ? "起床後に寝具や衣類が湿っていないか確かめ、気になる場合は乾いたものに替えましょう。"
      : "衣類が蒸れやすい場面では乾きやすい服を選び、室内の湿気が気になるときは湿度を確認しましょう。";
  }
  if (scene === "sleep" || scene === "evening") {
    return "寝る前に室内の湿度を確認し、暖房や送風が顔に直接当たる場合は風向きを変えましょう。";
  }
  return period.dew_min_c <= 3
    ? "外で乾いた風に当たる時間が長いなら、飲み物を手元に用意しましょう。室内の乾きが気になるときは湿度を確認しましょう。"
    : "作業中に目や喉が乾くときは、送風が顔に直接当たらないようにしましょう。";
}

function buildEnvironmentalCautions(temperature = {}, points = []) {
  const maxTemp = temperature?.max_c;
  const minTemp = temperature?.min_c;
  const gaps = points.slice(1).map((point, i) => (toMs(point.ts) - toMs(points[i].ts)) / HOUR_MS);
  const cadence = gaps.includes(1) || !gaps.includes(6) ? 1 : 6;
  const groups = new Map();
  let previousKey = null;
  points.forEach((point, i) => {
    const { key, factors } = classifyEnvironment(point);
    if (key) {
      if (!groups.has(key)) groups.set(key, { factors, windows: [] });
      const { windows } = groups.get(key);
      if (previousKey !== key || gaps[i - 1] > cadence) windows.push([]);
      windows.at(-1).push(point);
    }
    previousKey = key;
  });
  const cautions = [...groups].map(([key, { factors, windows }]) => {
    const periods = windows.map(rows => {
      const period = summarizeEnvironmentPeriod(rows, cadence);
      return { ...period, advice: environmentAdvice(key, period) };
    });
    const primary = [...periods].sort((a, b) => b.strength - a.strength || b.hours - a.hours)[0];
    const name = ENVIRONMENT_LABELS[key];
    return {
      key, name, factors, periods,
      label: `${name}（${periods.map(period => period.time).join("、")}）`,
      detail: primary.advice,
      level: "moderate",
      official_alert: false,
    };
  });

  if (Number.isFinite(maxTemp) && maxTemp >= 40) {
    cautions.push({
      key: "extreme_heat_40",
      level: "critical",
      label: "酷暑への注意",
      detail: "最高気温40℃以上の予測です。暑さを避け、涼しい場所で過ごせるよう予定を調整してください。",
      metric: "daily_max_temperature_c",
      value: round3(maxTemp),
      threshold: 40,
      official_alert: false,
      source: "radar_absolute_temperature_v1",
    });
  } else if (Number.isFinite(maxTemp) && maxTemp >= 35) {
    cautions.push({
      key: "extreme_heat_35",
      level: "high",
      label: "猛暑への注意",
      detail: "最高気温35℃以上の予測です。涼しい場所と飲み物を早めに確保してください。",
      metric: "daily_max_temperature_c",
      value: round3(maxTemp),
      threshold: 35,
      official_alert: false,
      source: "radar_absolute_temperature_v1",
    });
  }

  if (
    Number.isFinite(maxTemp)
    && Number.isFinite(minTemp)
    && (maxTemp < 0 || minTemp <= -5)
  ) {
    cautions.push({
      key: "extreme_cold",
      level: "high",
      label: "厳しい寒さへの注意",
      detail: "氷点下が続くか、氷点下5℃以下になる予測です。防寒と移動時の安全を優先してください。",
      metric: maxTemp < 0 ? "daily_max_temperature_c" : "daily_min_temperature_c",
      value: round3(maxTemp < 0 ? maxTemp : minTemp),
      threshold: maxTemp < 0 ? 0 : -5,
      official_alert: false,
      source: "radar_absolute_temperature_v1",
    });
  }

  return cautions.sort((a, b) => Number(b.level !== "moderate") - Number(a.level !== "moderate"));
}

function analyzeDataset(points) {
  const pressurePoints = points.filter((point) => isNumber(point.pressure_hpa));
  const temperaturePoints = points.filter((point) => isNumber(point.temp_c));
  const moisturePoints = points.filter((point) => isNumber(point.dew_point_c));

  const pressureUp = rollingDirection(pressurePoints, "pressure_hpa", "up", PRESSURE_WINDOWS);
  const pressureDown = rollingDirection(pressurePoints, "pressure_hpa", "down", PRESSURE_WINDOWS);
  const pressure = summarizeDirectionalChange(pressureUp, pressureDown);

  const temperatureUp = rollingDirection(
    temperaturePoints,
    "temp_c",
    "up",
    TEMPERATURE_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const temperatureDown = rollingDirection(
    temperaturePoints,
    "temp_c",
    "down",
    TEMPERATURE_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const temperature = summarizeDirectionalChange(temperatureUp, temperatureDown);
  const temperatureComfortTransition = rollingComfortDeparture(
    temperaturePoints,
    signedTemperatureComfortDistance,
    TEMPERATURE_COMFORT_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const temperatureShiftStrength = Math.max(
    temperatureComfortTransition.strength,
    temperature.strength * RELIEF_TRANSITION_SHARE
  );

  const moistureUp = rollingDirection(moisturePoints, "absolute_humidity_gm3", "up", MOISTURE_WINDOWS);
  const moistureDown = rollingDirection(moisturePoints, "absolute_humidity_gm3", "down", MOISTURE_WINDOWS);
  const moistureDirection = summarizeDirectionalChange(moistureUp, moistureDown);
  const moistureComfortTransition = rollingComfortDeparture(
    moisturePoints,
    signedMoistureComfortDistance,
    MOISTURE_COMFORT_WINDOWS
  );
  const moistureShiftStrength = Math.max(
    moistureComfortTransition.strength,
    moistureDirection.strength * MOISTURE_RELIEF_TRANSITION_SHARE
  );
  const cold = computeColdLevel(temperaturePoints);
  const heat = computeHeatLevel(temperaturePoints);
  const damp = computeDampLevel(moisturePoints, moistureUp.strength);
  const dry = computeDryLevel(moisturePoints, moistureDown.strength);

  return {
    pressure: {
      ...pressure,
      min_hpa: minOf(pressurePoints, "pressure_hpa"),
      max_hpa: maxOf(pressurePoints, "pressure_hpa"),
      up_max_delta: round3(pressureUp.max_delta),
      down_max_delta: round3(pressureDown.max_delta),
      up_window_hours: pressureUp.window_hours,
      down_window_hours: pressureDown.window_hours,
    },
    temperature: {
      ...temperature,
      raw_shift_strength: round3(temperature.strength),
      comfort_departure_strength: round3(temperatureComfortTransition.strength),
      comfort_relief_strength: round3(temperatureComfortTransition.relief_strength),
      scored_shift_strength: round3(temperatureShiftStrength),
      comfort_band_c: [TEMPERATURE_NEUTRAL_MIN_C, TEMPERATURE_NEUTRAL_MAX_C],
      min_c: minOf(temperaturePoints, "temp_c"),
      max_c: maxOf(temperaturePoints, "temp_c"),
      range_c: round3(rangeOf(temperaturePoints, "temp_c")),
      up_max_delta: round3(temperatureUp.max_delta),
      down_max_delta: round3(temperatureDown.max_delta),
      diurnal_change_discounted: true,
    },
    moisture: {
      state: classifyMoistureState(moisturePoints),
      direction: moistureDirection.direction,
      dominant_direction: moistureDirection.dominant_direction,
      raw_shift_strength: round3(moistureDirection.strength),
      comfort_departure_strength: round3(moistureComfortTransition.strength),
      comfort_relief_strength: round3(moistureComfortTransition.relief_strength),
      shift_strength: round3(moistureShiftStrength),
      min_dew_point_c: minOf(points, "dew_point_c"),
      max_dew_point_c: maxOf(points, "dew_point_c"),
      min_absolute_humidity_gm3: minOf(moisturePoints, "absolute_humidity_gm3"),
      max_absolute_humidity_gm3: maxOf(moisturePoints, "absolute_humidity_gm3"),
      absolute_humidity_up_strength: round3(moistureUp.strength),
      absolute_humidity_down_strength: round3(moistureDown.strength),
      relative_humidity_used_as_secondary: true,
      comfort_band_absolute_humidity_gm3: [
        MOISTURE_NEUTRAL_MIN_GM3,
        MOISTURE_NEUTRAL_MAX_GM3,
      ],
    },
    event_strengths: {
      pressure_shift: round3(pressure.strength),
      temperature_shift: round3(temperatureShiftStrength),
      cold: round3(cold),
      heat: round3(heat),
      damp: round3(damp),
      dry: round3(dry),
    },
  };
}

function buildTimelineRow(point, context) {
  const pressureUp = pointRollingDirection(context, point, "pressure_hpa", "up", PRESSURE_TIMELINE_WINDOWS);
  const pressureDown = pointRollingDirection(context, point, "pressure_hpa", "down", PRESSURE_TIMELINE_WINDOWS);
  const pressureShift = Math.max(pressureUp, pressureDown);
  const tempUp = pointRollingDirection(
    context,
    point,
    "temp_c",
    "up",
    TEMPERATURE_TIMELINE_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const tempDown = pointRollingDirection(
    context,
    point,
    "temp_c",
    "down",
    TEMPERATURE_TIMELINE_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const rawTempShift = Math.max(tempUp, tempDown);
  const comfortDeparture = pointRollingComfortDeparture(
    context,
    point,
    signedTemperatureComfortDistance,
    TEMPERATURE_COMFORT_TIMELINE_WINDOWS,
    { discountExpectedDiurnal: true }
  );
  const tempShift = Math.max(comfortDeparture, rawTempShift * RELIEF_TRANSITION_SHARE);
  // Attention uses all score windows (including 24h). Keep the existing
  // general timeline unchanged; only the temperature-shift attention consumes
  // these directional, comfort-weighted values.
  const temperatureAttention = {};
  for (const direction of ["up", "down"]) {
    const departure = pointRollingComfortDeparture(
      context, point, signedTemperatureComfortDistance, TEMPERATURE_COMFORT_WINDOWS,
      { discountExpectedDiurnal: true, direction }
    );
    const transition = pointRollingDirection(
      context, point, "temp_c", direction, TEMPERATURE_WINDOWS,
      { discountExpectedDiurnal: true }
    );
    temperatureAttention[direction] = Math.max(departure, transition * RELIEF_TRANSITION_SHARE);
  }
  const moistureUp = pointRollingDirection(
    context,
    point,
    "absolute_humidity_gm3",
    "up",
    MOISTURE_TIMELINE_WINDOWS
  );
  const moistureDown = pointRollingDirection(
    context,
    point,
    "absolute_humidity_gm3",
    "down",
    MOISTURE_TIMELINE_WINDOWS
  );
  const rawMoistureShift = Math.max(moistureUp, moistureDown);
  const moistureComfortDeparture = pointRollingComfortDeparture(
    context,
    point,
    signedMoistureComfortDistance,
    MOISTURE_COMFORT_TIMELINE_WINDOWS
  );
  const moistureShift = Math.max(
    moistureComfortDeparture,
    rawMoistureShift * MOISTURE_RELIEF_TRANSITION_SHARE
  );
  const cold = isNumber(point.temp_c) ? clamp01((18 - point.temp_c) / 23) : 0;
  const heat = isNumber(point.temp_c) ? clamp01((point.temp_c - 27) / 13) : 0;
  const damp = pointDampDistance(point);
  const dry = pointDryDistance(point);
  const total =
    pressureShift +
    Math.max(tempShift, cold, heat) * 0.9 +
    Math.max(moistureShift, damp, dry) * 0.85;

  return {
    ts: point.ts,
    pressure_shift: round3(pressureShift),
    pressure_down: round3(pressureDown),
    pressure_up: round3(pressureUp),
    temp_shift: round3(tempShift),
    temp_up: round3(tempUp),
    temp_down: round3(tempDown),
    temp_attention_up: round3(temperatureAttention.up),
    temp_attention_down: round3(temperatureAttention.down),
    cold: round3(cold),
    heat: round3(heat),
    moisture_shift: round3(moistureShift),
    moisture_up: round3(moistureUp),
    moisture_down: round3(moistureDown),
    damp: round3(damp),
    dry: round3(dry),
    total: round3(total),
  };
}

function signedTemperatureComfortDistance(point) {
  const temperature = point?.temp_c;
  if (!Number.isFinite(temperature)) return 0;
  if (temperature < TEMPERATURE_NEUTRAL_MIN_C) {
    return -clamp01((TEMPERATURE_NEUTRAL_MIN_C - temperature) / 12);
  }
  if (temperature > TEMPERATURE_NEUTRAL_MAX_C) {
    return clamp01((temperature - TEMPERATURE_NEUTRAL_MAX_C) / 10);
  }
  return 0;
}

function pointDampDistance(point) {
  return isNumber(point.dew_point_c) ? clamp01((point.dew_point_c - 17) / 10) : 0;
}

function pointDryDistance(point) {
  return isNumber(point.dew_point_c) ? clamp01((8 - point.dew_point_c) / 10) : 0;
}

function signedMoistureComfortDistance(point) {
  return pointDampDistance(point) - pointDryDistance(point);
}

function classifyMoistureState(points) {
  const damp = points.some(point => pointDampDistance(point) > 0);
  const dry = points.some(point => pointDryDistance(point) > 0);
  return damp && dry ? "mixed" : damp ? "damp" : dry ? "dry" : "neutral";
}

function comfortTransition(startSigned, endSigned) {
  const start = Number(startSigned) || 0;
  const end = Number(endSigned) || 0;
  const startDistance = Math.abs(start);
  const endDistance = Math.abs(end);
  const crossesComfortBand = start * end < 0;
  if (crossesComfortBand) {
    return { worsening: endDistance, relief: startDistance };
  }
  return {
    worsening: Math.max(0, endDistance - startDistance),
    relief: Math.max(0, startDistance - endDistance),
  };
}

function rollingComfortDeparture(points, distanceFn, windows, options = {}) {
  let best = { strength: 0, relief_strength: 0, start: null, end: null, window_hours: null };
  if (points.length < 2) return best;

  for (const window of windows) {
    const maxMs = window.hours * HOUR_MS;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const start = points[i];
        const end = points[j];
        const elapsed = toMs(end.ts) - toMs(start.ts);
        if (elapsed <= 0) continue;
        if (elapsed > maxMs) break;
        const transition = comfortTransition(distanceFn(start), distanceFn(end));
        const diurnalFactor = options.discountExpectedDiurnal
          ? expectedDiurnalFactor(start.ts, end.ts, Number(end?.temp_c) >= Number(start?.temp_c) ? "up" : "down", elapsed)
          : 1;
        const strength = changeLoad((transition.worsening / window.threshold) * window.weight * diurnalFactor);
        const reliefStrength = changeLoad((transition.relief / window.threshold) * window.weight * diurnalFactor);
        if (strength > best.strength) {
          best = {
            ...best,
            strength,
            start: start.ts,
            end: end.ts,
            window_hours: window.hours,
          };
        }
        best.relief_strength = Math.max(best.relief_strength, reliefStrength);
      }
    }
  }

  return best;
}

function pointRollingComfortDeparture(points, current, distanceFn, windows, options = {}) {
  const currentMs = toMs(current?.ts);
  if (!Number.isFinite(currentMs)) return 0;
  let best = 0;
  for (const window of windows) {
    const maxMs = window.hours * HOUR_MS;
    for (const previous of points) {
      const elapsed = currentMs - toMs(previous?.ts);
      if (elapsed <= 0 || elapsed > maxMs) continue;
      if (options.direction === "up" && Number(current.temp_c) <= Number(previous.temp_c)) continue;
      if (options.direction === "down" && Number(current.temp_c) >= Number(previous.temp_c)) continue;
      const transition = comfortTransition(distanceFn(previous), distanceFn(current));
      const diurnalFactor = options.discountExpectedDiurnal
        ? expectedDiurnalFactor(previous.ts, current.ts, Number(current?.temp_c) >= Number(previous?.temp_c) ? "up" : "down", elapsed)
        : 1;
      best = Math.max(
        best,
        changeLoad((transition.worsening / window.threshold) * window.weight * diurnalFactor)
      );
    }
  }
  return best;
}

function rollingDirection(points, field, mode, windows, options = {}) {
  let best = { strength: 0, max_delta: 0, window_hours: null, start: null, end: null };
  if (points.length < 2) return best;

  for (const window of windows) {
    const maxMs = window.hours * HOUR_MS;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const a = points[i];
        const b = points[j];
        const elapsed = toMs(b.ts) - toMs(a.ts);
        if (elapsed <= 0) continue;
        if (elapsed > maxMs) break;
        if (options.firstTarget != null && toMs(b.ts) < options.firstTarget) continue;
        if (!isNumber(a[field]) || !isNumber(b[field])) continue;
        const delta = mode === "down" ? a[field] - b[field] : b[field] - a[field];
        if (delta <= 0) continue;
        const diurnalFactor = options.discountExpectedDiurnal
          ? expectedDiurnalFactor(a.ts, b.ts, mode, elapsed)
          : 1;
        const strength = changeLoad((delta / window.threshold) * window.weight * diurnalFactor);
        if (strength > best.strength) {
          best = {
            strength,
            max_delta: delta,
            window_hours: window.hours,
            start: a.ts,
            end: b.ts,
          };
        }
      }
    }
  }

  return best;
}

function pointRollingDirection(points, current, field, mode, windows, options = {}) {
  if (!isNumber(current?.[field])) return 0;
  const currentMs = toMs(current.ts);
  let best = 0;
  for (const window of windows) {
    const maxMs = window.hours * HOUR_MS;
    for (const previous of points) {
      if (!isNumber(previous?.[field])) continue;
      const elapsed = currentMs - toMs(previous.ts);
      if (elapsed <= 0 || elapsed > maxMs) continue;
      const delta = mode === "down"
        ? previous[field] - current[field]
        : current[field] - previous[field];
      if (delta <= 0) continue;
      const diurnalFactor = options.discountExpectedDiurnal
        ? expectedDiurnalFactor(previous.ts, current.ts, mode, elapsed)
        : 1;
      best = Math.max(best, changeLoad((delta / window.threshold) * window.weight * diurnalFactor));
    }
  }
  return best;
}

function expectedDiurnalFactor(startTs, endTs, mode, elapsedMs) {
  // Preserve the ordinary warming/cooling discount (0.55..1), but blend across
  // four hours around each former hourly boundary. Fractional JST hours avoid
  // introducing new jumps at :00. This is a model heuristic, not a measured
  // physiological threshold. Scoring and attention windows share this helper.
  void startTs;
  void elapsedMs;
  const ts = new Date(endTs).getTime();
  if (!Number.isFinite(ts)) return 1;
  const hour = ((ts / 3600000 + 9) % 24 + 24) % 24;
  const blend = (start, end) => {
    const x = clamp01((hour - start) / (end - start));
    return x * x * (3 - 2 * x);
  };
  const expected = mode === "up"
    ? blend(4.5, 8.5) * (1 - blend(13.5, 17.5))
    : mode === "down"
      ? 1 - blend(3.5, 7.5) * (1 - blend(13.5, 17.5))
      : 0;
  return 1 - 0.45 * expected;
}

function summarizeDirectionalChange(up, down) {
  const upStrength = clamp01(up?.strength || 0);
  const downStrength = clamp01(down?.strength || 0);
  const strength = Math.max(upStrength, downStrength);
  const lower = Math.min(upStrength, downStrength);
  const reversal = lower >= 0.3 && lower >= strength * 0.5;
  let direction = "steady";
  if (strength >= 0.08) direction = reversal ? "mixed" : upStrength > downStrength ? "up" : "down";
  const dominantDirection = upStrength > downStrength ? "up" : "down";
  return {
    strength: round3(strength),
    direction,
    dominant_direction: dominantDirection,
    reversal,
    up_strength: round3(upStrength),
    down_strength: round3(downStrength),
  };
}

function computeColdLevel(points) {
  if (!points.length) return 0;
  const loads = points.map((point) => clamp01((18 - point.temp_c) / 23));
  return clamp01(0.6 * Math.max(...loads) + 0.4 * loads.reduce((a, b) => a + b, 0) / loads.length);
}

function computeHeatLevel(points) {
  if (!points.length) return 0;
  const loads = points.map((point) => clamp01((point.temp_c - 27) / 13));
  return clamp01(0.6 * Math.max(...loads) + 0.4 * loads.reduce((a, b) => a + b, 0) / loads.length);
}

function computeDampLevel(points, moistureRiseStrength) {
  if (!points.length) return 0;
  const values = points.map(pointDampDistance);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const highRatio = values.reduce((sum, value) => sum + clamp01((value - 0.2) / 0.3), 0) / values.length;
  const severeRatio = values.reduce((sum, value) => sum + clamp01((value - 0.55) / 0.3), 0) / values.length;
  const max = Math.max(...values);
  return clamp01(
    average * 0.38 + highRatio * 0.2 + severeRatio * 0.15 + max * 0.27 + clamp01(moistureRiseStrength) * 0.08
  );
}

function computeDryLevel(points, moistureDropStrength) {
  if (!points.length) return 0;
  const values = points.map(pointDryDistance);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const lowRatio = values.reduce((sum, value) => sum + clamp01((value - 0.2) / 0.3), 0) / values.length;
  const severeRatio = values.reduce((sum, value) => sum + clamp01((value - 0.55) / 0.3), 0) / values.length;
  const max = Math.max(...values);
  return clamp01(
    average * 0.38 + lowRatio * 0.2 + severeRatio * 0.15 + max * 0.27 + clamp01(moistureDropStrength) * 0.08
  );
}

function mergeSingleStrength(day, bridge) {
  const base = clamp01(day || 0);
  const overnight = clamp01(bridge || 0);
  return round3(overnight < 0.12 ? base : Math.max(base, base * 0.82 + overnight * 0.28));
}

function mergeBridgeStrengths(day, bridge) {
  const out = {};
  for (const key of EVENT_KEYS) {
    const base = clamp01(day?.[key] || 0);
    const overnight = clamp01(bridge?.[key] || 0);
    out[key] = round3(overnight < 0.12 ? base : Math.max(base, base * 0.82 + overnight * 0.28));
  }
  return out;
}

function pickMergedDirection({ dayDirection, dayStrength, bridgeDirection, bridgeStrength }) {
  if (Number(bridgeStrength || 0) > Number(dayStrength || 0) * 1.25 && bridgeDirection) return bridgeDirection;
  return dayDirection || bridgeDirection || "steady";
}

function pickMergedDominantDirection({ dayDominant, dayStrength, bridgeDominant, bridgeStrength }) {
  if (Number(bridgeStrength || 0) > Number(dayStrength || 0) * 1.25 && bridgeDominant) {
    return bridgeDominant;
  }
  return dayDominant || bridgeDominant || "down";
}

function eventToPresentationExact({ eventKey, pressureDirection, temperatureDirection, eventStrengths }) {
  if (eventKey === "pressure_shift") return pressureDirection === "up" ? "pressure_up" : "pressure_down";
  if (eventKey === "temperature_shift") return "temp_shift";
  if (eventKey === "cold" || eventKey === "heat" || eventKey === "damp" || eventKey === "dry") return eventKey;
  if (Math.max(eventStrengths?.cold || 0, eventStrengths?.heat || 0) > 0.05) {
    return temperatureDirection === "down" ? "cold" : "heat";
  }
  return "none";
}

function exactToCompat(exact, directions = {}) {
  if (exact === "pressure_down") return { main_trigger: "pressure", trigger_dir: "down" };
  if (exact === "pressure_up") return { main_trigger: "pressure", trigger_dir: "up" };
  if (exact === "temp_shift") return { main_trigger: "temp", trigger_dir: "change" };
  if (exact === "cold") return { main_trigger: "temp", trigger_dir: "down" };
  if (exact === "heat") return { main_trigger: "temp", trigger_dir: "up" };
  if (exact === "damp") return { main_trigger: "humidity", trigger_dir: "up" };
  if (exact === "dry") return { main_trigger: "humidity", trigger_dir: "down" };
  return { main_trigger: "weather", trigger_dir: "none" };
}

function pickTopEvent(eventStrengths) {
  const entries = Object.entries(eventStrengths || {}).sort((a, b) => Number(b[1]) - Number(a[1]));
  return Number(entries[0]?.[1] || 0) > 0.05 ? entries[0][0] : "none";
}

function buildChannelPeaks(timeline, fallback) {
  const keys = [
    "pressure_shift",
    "pressure_down",
    "pressure_up",
    "temp_shift",
    "temp_down",
    "temp_up",
    "cold",
    "heat",
    "moisture_shift",
    "moisture_down",
    "moisture_up",
    "damp",
    "dry",
  ];
  return Object.fromEntries(keys.map((key) => [key, findChannelPeak(timeline, key, fallback)]));
}

function findChannelPeak(timeline, key, fallback) {
  if (key === "temp_shift") {
    return findPeakWindow(timeline.map((row) => ({
      ...row,
      total: Math.max(row.temp_attention_up, row.temp_attention_down),
    })), fallback, ["temp_attention_up", "temp_attention_down"]);
  }
  return findPeakWindow(timeline.map((row) => ({ ...row, total: Number(row?.[key] || 0) })), fallback);
}

function findPeakWindow(rows, fallback = { start: "09:00", end: "12:00" }, directionKeys = null) {
  if (!Array.isArray(rows) || !rows.length) return fallback;
  let best = { sum: -1, count: 0, startIndex: 0, endIndex: 0 };
  for (let i = 0; i < rows.length; i += 1) {
    let sum = 0;
    let count = 0;
    let endIndex = i;
    for (let j = i; j < Math.min(rows.length, i + 3); j += 1) {
      sum += Number(rows[j]?.total || 0);
      count += 1;
      endIndex = j;
    }
    if (sum > best.sum) best = { sum, count, startIndex: i, endIndex };
  }
  let direction = null;
  if (directionKeys) {
    const window = rows.slice(best.startIndex, best.endIndex + 1);
    const up = window.reduce((sum, row) => sum + Number(row[directionKeys[0]] || 0), 0);
    const down = window.reduce((sum, row) => sum + Number(row[directionKeys[1]] || 0), 0);
    direction = up === down ? (up > 0 ? "mixed" : "steady") : up > down ? "up" : "down";
  }
  return {
    start: timeLabel(rows[best.startIndex]?.ts) || fallback.start,
    end: timeLabel(rows[best.endIndex]?.ts, 1) || fallback.end,
    strength: round3(best.sum / Math.max(1, best.count)),
    ...(directionKeys ? { direction } : {}),
  };
}

function preparePoints(points) {
  if (!Array.isArray(points)) return [];
  return points
    .map((point) => {
      const temp = numberOrNull(point?.temp_c);
      const humidity = numberOrNull(point?.humidity_pct);
      const suppliedDewPoint = numberOrNull(point?.dew_point_c);
      const dewPoint = suppliedDewPoint ?? calculateDewPoint(temp, humidity);
      return {
        ts: point?.ts || null,
        pressure_hpa: numberOrNull(point?.pressure_hpa),
        temp_c: temp,
        humidity_pct: humidity,
        dew_point_c: dewPoint,
        absolute_humidity_gm3: calculateAbsoluteHumidity(temp, dewPoint),
      };
    })
    .filter((point) => point.ts && Number.isFinite(toMs(point.ts)))
    .sort((a, b) => toMs(a.ts) - toMs(b.ts));
}

function calculateDewPoint(temp, humidity) {
  if (!isNumber(temp) || !isNumber(humidity) || humidity <= 0) return null;
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(clamp(humidity, 1, 100) / 100) + (a * temp) / (b + temp);
  return round3((b * gamma) / (a - gamma));
}

function calculateAbsoluteHumidity(temp, dewPoint) {
  if (!isNumber(temp) || !isNumber(dewPoint)) return null;
  const vaporPressure = 6.112 * Math.exp((17.67 * dewPoint) / (dewPoint + 243.5));
  return round3((216.7 * vaporPressure) / (temp + 273.15));
}

function mergeByTimestamp(points) {
  return [...new Map(points.map((point) => [point.ts, point])).values()].sort((a, b) => toMs(a.ts) - toMs(b.ts));
}

function minOf(points, field) {
  const values = points.map((point) => point?.[field]).filter(isNumber);
  return values.length ? round3(Math.min(...values)) : null;
}

function maxOf(points, field) {
  const values = points.map((point) => point?.[field]).filter(isNumber);
  return values.length ? round3(Math.max(...values)) : null;
}

function rangeOf(points, field) {
  const min = minOf(points, field);
  const max = maxOf(points, field);
  return isNumber(min) && isNumber(max) ? max - min : 0;
}

function timeLabel(ts, addHours = 0) {
  const ms = toMs(ts);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms + addHours * HOUR_MS);
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function jstHour(ts) {
  const ms = toMs(ts);
  if (!Number.isFinite(ms)) return 0;
  return Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    hour: "numeric",
    hourCycle: "h23",
  }).format(new Date(ms)));
}

function emptyEvents() {
  return Object.fromEntries(EVENT_KEYS.map((key) => [key, 0]));
}

function roundMap(source) {
  return Object.fromEntries(EVENT_KEYS.map((key) => [key, round3(source?.[key] || 0)]));
}

function toMs(value) {
  return new Date(value).getTime();
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isNumber(value) {
  if (value === null || value === undefined || value === "") return false;
  return Number.isFinite(Number(value));
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function round3(value) {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}
