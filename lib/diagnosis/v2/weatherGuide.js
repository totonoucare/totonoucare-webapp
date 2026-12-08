import { buildConstitutionWeatherAffinityV2 } from "../../radar_v1/personalizeForecastV2.js";

const DIRECTION_DISPLAY_DIFFERENCE = 0.02;
const ENVIRONMENT_DISPLAY_AFFINITY = 0.08;

export function buildWeatherGuide({ computed = {}, answers = {} } = {}) {
  const { weights, trace, normalized_constitution: profile } = buildConstitutionWeatherAffinityV2({
    constitution: {
      ...computed,
      env: {
        ...computed.env,
        vectors: answers.env_vectors ?? computed.env?.vectors,
      },
    },
  });
  const reserve = profile.axes.reserve_score;
  const reserveNote = reserve <= -0.25
    ? "体力が少なめのため、気圧が上下したときの負担を両方向でやや大きく見積もります。"
    : reserve >= 0.25
      ? "体力が充実している傾向を踏まえ、上昇・低下どちらの負担もやや小さく見積もります。"
      : "気圧が上がる日と下がる日の両方を、あなたの体力に合わせて見ています。";
  const down = trace.pressure_down.direction_multiplier;
  const up = trace.pressure_up.direction_multiplier;
  const difference = Math.round((up - down) * 100) / 100;
  const directionNote = Math.abs(difference) < DIRECTION_DISPLAY_DIFFERENCE ? null : difference > 0
    ? "予報では、ブレーキ傾向に応じて上昇時の負担を少し大きく見積もります。"
    : "予報では、アクセル傾向に応じて低下時の負担を少し大きく見積もります。";
  const answerNote = profile.env.vectors.includes("pressure_shift")
    ? "チェックで「気圧の変化」を選んだ回答も、予報に反映しています。"
    : profile.env.sensitivity > 0
      ? "天気で体調が変わることがある、という回答も、予報に反映しています。"
      : null;
  const pressure = {
    key: "pressure_shift",
    label: "気圧の変化",
    body: `気圧の変化への反応を、気・血・水の傾向と体力から見ています。${reserveNote}`,
    directionNote,
    answerNote,
  };
  const environment = [
    { key: "cold", label: "寒さ",
      body: trace.cold.cold_score || trace.cold.thermo_answer || trace.cold.thermo_answer_mixed
        ? "チェックで冷えやすさが見られました。寒い日は手足や体が冷えやすい場面に気を配りましょう。"
        : "寒い日は、体の冷えや動き始めのこわばりに気を配りましょう。" },
    { key: "heat", label: "暑さ",
      body: trace.heat.heat_score || trace.heat.thermo_answer || trace.heat.thermo_answer_mixed
        ? "チェックで熱がこもりやすい傾向が見られました。暑い時間は、涼しく過ごせる場所を意識しましょう。"
        : "暑い日は、ほてりや疲れを感じる場面に気を配りましょう。" },
    { key: "damp", label: "湿気",
      body: trace.damp.self_reported_trigger
        ? "チェックで湿気を気になる要因に選びました。湿気が多い日は、手足の重だるさなどを振り返ってみましょう。"
        : trace.damp.material_fluid_damp >= 0.06
          ? "水分の滞りの傾向を踏まえ、湿気が多い日は体の重だるさを確認しましょう。"
          : "湿気が多い日は、体が重く感じる時間帯や疲れの出方を振り返ってみましょう。" },
    { key: "dry", label: "乾燥",
      body: trace.dry.self_reported_trigger
        ? "チェックで乾燥を気になる要因に選びました。空気が乾く日は、目や喉などの乾きに気を配りましょう。"
        : trace.dry.material_fluid_deficiency >= 0.06
          ? "潤いが不足しやすい傾向を踏まえ、空気が乾く日は目や喉などの乾きに気を配りましょう。"
          : "空気が乾く日は、目や喉などの乾きが気になる場面を振り返ってみましょう。" },
  ].filter(({ key }) => {
    const { base, environment_sensitivity = 0 } = trace[key];
    return weights[key] - base - environment_sensitivity >= ENVIRONMENT_DISPLAY_AFFINITY;
  });

  return { pressure, environment };
}
