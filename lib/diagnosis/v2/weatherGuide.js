import { buildConstitutionWeatherAffinityV2 } from "../../radar_v1/personalizeForecastV2.js";

const DIRECTION_DISPLAY_DIFFERENCE = 0.02;
const ENVIRONMENT_DISPLAY_AFFINITY = 0.08;

const PRESSURE_DIRECTION = {
  up: {
    title: "この体質で気圧が上がるとき",
    body: "気圧が上がると、外から体にかかる圧が増します。未病レーダーでは、これを「締まる向き」の変化と捉えています。ブレーキ優位は刺激に対して身を守り、動き出しがゆっくりになりやすい体質です。同じ向きの変化が続くと、重だるさや動き始めのこわばりが出やすいと見立てます。",
    forecast: "外からの圧が増す「締まる向き」の変化です。ブレーキ優位の体質では、体を守る方向の反応が強まり、動き始めに重だるさが出やすいと見ています。",
  },
  down: {
    title: "この体質で気圧が下がるとき",
    body: "気圧が下がると、外から体にかかる圧が弱まります。未病レーダーでは、これを「広がる向き」の変化と捉えています。アクセル優位は刺激に対して反応が立ち上がり、内側に張りをためやすい体質です。同じ向きの変化が続くと、胸や首肩の張りが出やすいと見立てます。",
    forecast: "外からの圧が弱まる「広がる向き」の変化です。アクセル優位の体質では、内側に力が入り、胸や首肩の張りが出やすいと見ています。",
  },
};

function reserveLevel(score) {
  if (score <= -0.25) return "small";
  if (score >= 0.25) return "large";
  return "standard";
}

function pressureGuide(affinity) {
  const { trace, normalized_constitution: profile } = affinity;
  const reserve = reserveLevel(profile.axes.reserve_score);
  const body = reserve === "small"
    ? "気圧が大きく動く日は、外の変化に合わせながら普段の調子を保つ力が要ります。体力が少なめの人は、活動を続けたり、疲れたあとに調子を戻したりする力に余裕が小さめです。そのため、気圧の上昇・低下のどちらでも、いつもの疲れや重さが表れやすいと見立てます。"
    : reserve === "large"
      ? "体力には、活動を続ける力や、疲れたあとに調子を取り戻す力も含まれます。体力が充実している傾向のある人は、気圧が上がる日も下がる日も、変化に合わせながら普段の調子を保ちやすいと考えます。"
      : "体力には、活動を続ける力や、疲れたあとに調子を取り戻す力も含まれます。気圧が上がるときも下がるときも、外の変化に合わせて調子を保つ力に関わると考えます。";

  const difference = trace.pressure_up.direction_multiplier - trace.pressure_down.direction_multiplier;
  const direction = Math.abs(Math.round(difference * 100) / 100) < DIRECTION_DISPLAY_DIFFERENCE
    ? null : difference > 0 ? "up" : "down";
  const directionCopy = PRESSURE_DIRECTION[direction];
  return {
    key: "pressure_shift",
    label: "気圧の変化",
    body,
    reserve,
    direction,
    directionTitle: directionCopy?.title || null,
    directionNote: directionCopy?.body || null,
  };
}

function environmentInfluences({ weights, trace }) {
  return [
    { key: "cold", label: "寒さ",
      body: trace.cold.cold_score >= 0.06 || trace.cold.thermo_answer || trace.cold.thermo_answer_mixed
        ? "手足やお腹が冷えやすい傾向があります。気温が下がると、動き始めのこわばりや体の重さに表れやすいと見ています。"
        : "冷えると体の動きが鈍りやすく、いつも張る場所がこわばることがあります。外気温が低い時間の、手足の冷えと動きやすさが目印です。" },
    { key: "heat", label: "暑さ",
      body: trace.heat.heat_score >= 0.06 || trace.heat.thermo_answer || trace.heat.thermo_answer_mixed
        ? "熱がこもりやすい傾向があります。暑さが続く日は、顔や上半身のほてりや、午後に疲れが出る時間に目を向けましょう。"
        : "蒸し暑い場所や空気の動かない場所では、熱や疲れが残りやすいことがあります。涼しい場所に移った後の変化も目印です。" },
    { key: "damp", label: "湿気",
      body: trace.damp.material_fluid_damp >= 0.06
        ? "水分の滞りが目立つ体質です。湿気の多い日は、その重さが手足や体の重だるさとして出やすいと見ています。"
        : "空気に水分が多い日は、手足の重さがいつもの動き始めや、長く座ったあとに出るかを見てみましょう。" },
    { key: "dry", label: "乾燥",
      body: trace.dry.material_fluid_deficiency >= 0.06
        ? "潤いが不足しやすい体質です。空気が乾く日は、目や喉の乾きや、話した後のかすれに表れやすいと見ています。"
        : "空気が乾く日は、作業や会話が続いたあとに目や喉の乾きを感じやすい場面を見てみましょう。" },
  ].map(item => {
    const { base, environment_sensitivity = 0 } = trace[item.key];
    const strength = Math.round((weights[item.key] - base - environment_sensitivity) * 1000) / 1000;
    return { ...item, strength };
  }).filter(item => item.strength >= ENVIRONMENT_DISPLAY_AFFINITY);
}

export function buildWeatherGuide({ computed = {}, answers = {} } = {}) {
  const affinity = buildConstitutionWeatherAffinityV2({
    constitution: {
      ...computed,
      env: {
        ...computed.env,
        vectors: answers.env_vectors ?? computed.env?.vectors,
      },
    },
  });
  const eligible = environmentInfluences(affinity);
  const environment = [["cold", "heat"], ["damp", "dry"]].flatMap(group => {
    const [first, second] = eligible.filter(item => group.includes(item.key))
      .sort((a, b) => b.strength - a.strength);
    if (!first || (second && first.strength === second.strength)) return [];
    return [{ key: first.key, label: first.label, body: first.body }];
  });
  return {
    pressure: pressureGuide(affinity),
    environment,
    environmentKeys: eligible.map(item => item.key),
  };
}

export function forecastPressureReason(pressure, direction) {
  if (!pressure) return null;
  if (direction === pressure.direction && PRESSURE_DIRECTION[direction]) {
    return PRESSURE_DIRECTION[direction].forecast;
  }
  if (pressure.reserve === "small") {
    return "体力が少なめで変化に合わせて調子を保つ余裕が小さいため、この時間は気圧の変化が体に響きやすいと見ています。";
  }
  return "この時間帯は気圧の変化が大きく、普段の調子を保つための負担が増えると見ています。";
}
