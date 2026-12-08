// lib/diagnosis/v2/labels.js

/**
 * 未病レーダー v2 Labels
 *
 * Core label:
 * - accel_batt_small / accel_batt_standard / accel_batt_large
 * - brake_batt_small / brake_batt_standard / brake_batt_large
 */

/** @typedef {'fatigue'|'sleep'|'neck_shoulder'|'low_back_pain'|'swelling'|'headache'|'dizziness'|'mood'} Symptom */
/** @typedef {'accel_batt_small'|'accel_batt_standard'|'accel_batt_large'|'brake_batt_small'|'brake_batt_standard'|'brake_batt_large'} CoreCode */
/** @typedef {'qi_stagnation'|'qi_deficiency'|'blood_deficiency'|'blood_stasis'|'fluid_damp'|'fluid_deficiency'} SubLabelCode */
/** @typedef {'lung_li'|'heart_si'|'kidney_bl'|'liver_gb'|'spleen_st'|'pc_sj'} MeridianCode */

export const MATERIAL_SCORE_LABELS = {
  qi_deficiency: "気の不足",
  qi_stagnation: "気の滞り",
  blood_deficiency: "血の不足",
  blood_stasis: "血の滞り",
  fluid_deficiency: "潤いの不足",
  fluid_damp: "水分の滞り",
};

export const CORE_LABELS = {
  accel_batt_small: {
    title: "チーター型",
    short: "アクセル優位 × 体力 少なめ",
    tcm_hint:
      "チーターの短距離走のように、瞬間的に力を出すのが得意。勢いを保ち続けると疲れが出やすいタイプです。",
  },
  accel_batt_standard: {
    title: "オオカミ型",
    short: "アクセル優位 × 体力 中くらい",
    tcm_hint:
      "オオカミが一定の歩調で進むように、動き出すと調子が乗り、普段のペースを保ちやすいタイプです。",
  },
  accel_batt_large: {
    title: "シャチ型",
    short: "アクセル優位 × 体力 充実",
    tcm_hint:
      "シャチが力強く泳ぎ続けるように、動きに勢いがつき、その勢いを長く保ちやすいタイプです。",
  },
  brake_batt_small: {
    title: "ハリネズミ型",
    short: "ブレーキ優位 × 体力 少なめ",
    tcm_hint:
      "ハリネズミが身を丸めるように、刺激に対して体を守る方向に反応しやすく、活動を続けると疲れが出やすいタイプです。",
  },
  brake_batt_standard: {
    title: "ペンギン型",
    short: "ブレーキ優位 × 体力 中くらい",
    tcm_hint:
      "ペンギンが一歩ずつ進むように、動き始めはゆっくり。自分のペースに入ると、普段の活動を続けやすいタイプです。",
  },
  brake_batt_large: {
    title: "ゾウ型",
    short: "ブレーキ優位 × 体力 充実",
    tcm_hint:
      "ゾウがどっしり歩くように、動きはゆっくりめで、長く動き続ける余力を保ちやすいタイプです。",
  },
};

/**
 * Sub label dictionary
 */
export const SUB_LABELS = {
  qi_stagnation: {
    title: "緊張で巡り・気分が詰まりやすい（気滞）",
    short: "気滞",
    action_hint:
      "オンオフの切り替えが苦手になり、無意識に力が入りやすくなっています。深呼吸や香りの良いお茶などで、体に「休むサイン」を送ると緊張がほどけやすくなります。",
  },
  qi_deficiency: {
    title: "エネルギー不足になりやすい（気虚)",
    short: "気虚",
    action_hint:
      "活動と回復に使える余力が少なく、消耗しやすい状態です。無理に動いて発散するよりも、短時間でも横になるなど、まず回復へ回す時間を優先してください。",
  },
  blood_deficiency: {
    title: "滋養が足りず回復しにくい（血虚）",
    short: "血虚",
    action_hint:
      "全身に栄養と潤いを運ぶ働きが不足しています。特に目や頭の使いすぎは消耗を加速させるため、スマホを置いて視覚の刺激を減らすと、睡眠の質や回復力が底上げされます。",
  },
  blood_stasis: {
    title: "こわばり・滞りが残りやすい（血瘀）",
    short: "血瘀",
    action_hint:
      "局所的なこわばりや、巡りの滞りが残りやすい傾向です。同じ姿勢をこまめに変え、無理のない範囲で体を動かしましょう。冷えを伴うときは、心地よい程度に温めます。",
  },
  fluid_damp: {
    title: "水分代謝が滞り、重だるさが出やすい（痰湿）",
    short: "痰湿",
    action_hint:
      "水分をため込み、重だるさやむくみが出やすい傾向です。甘いものや脂っこいものの重ね食いを控え、体力に合わせて歩くなど、こまめに体を動かしましょう。冷えを伴うときは、冷たいものも控えめに。",
  },
  fluid_deficiency: {
    title: "乾きやすく潤いが足りない（津液不足）",
    short: "津液不足",
    action_hint:
      "体を冷まし、滑らかに動かすための「潤い」が不足しやすい状態です。汗のかきすぎや夜更かしを避け、体に水分を留める（保つ）食事や過ごし方を意識すると整いやすいです。",
  },
};

export const MERIDIAN_LINES = {
  lung_li: {
    title: "首・鎖骨まわりライン",
    body_area: "首〜鎖骨〜腕の外側",
    meridians: ["肺経", "大腸経"],
    organs_hint:
      "呼吸が浅くなった時や、自律神経やバリア機能の乱れがサインとして現れやすいゾーンです。",
  },
  heart_si: {
    title: "肩〜腕ライン",
    body_area: "肩甲骨まわり〜腕の内側〜小指側",
    meridians: ["心経", "小腸経"],
    organs_hint:
      "頭の使いすぎや緊張、睡眠の質が低下した時にこわばりとして現れやすいゾーンです。",
  },
  kidney_bl: {
    title: "背骨・下半身軸ライン",
    body_area: "背中〜腰〜脚の後ろ側",
    meridians: ["腎経", "膀胱経"],
    organs_hint:
      "冷えや、根本的なエネルギーの消耗が、背中の張りや腰の重さとして現れやすいゾーンです。",
  },
  liver_gb: {
    title: "体側・ねじりライン",
    body_area: "脇腹〜股関節〜脚の外側/内側",
    meridians: ["肝経", "胆経"],
    organs_hint:
      "ストレスや我慢、感情の抑圧が、体の側面の張りや巡りの悪さとして現れやすいゾーンです。",
  },
  spleen_st: {
    title: "前面・消化軸ライン",
    body_area: "お腹〜太もも前〜すね",
    meridians: ["脾経", "胃経"],
    organs_hint:
      "胃腸の疲れや水分代謝の滞りが、お腹の重さや前面のだるさとして現れやすいゾーンです。",
  },
  pc_sj: {
    title: "上肢外側ライン",
    body_area: "腕の外側〜肩の外側〜手の甲側",
    meridians: ["心包経", "三焦経"],
    organs_hint:
      "上半身の熱や過度な緊張が逃げ場を失った時に、腕や肩周りの重さとして現れやすいゾーンです。",
  },
};

export const SYMPTOM_LABELS = {
  fatigue: "だるさ・疲労",
  sleep: "睡眠",
  digestion: "胃腸の調子",
  neck_shoulder: "首肩のつらさ",
  low_back_pain: "腰のつらさ",
  swelling: "むくみ",
  headache: "頭痛",
  dizziness: "めまい",
  mood: "気分の浮き沈み",
};

export function normalizeThermo(obj) {
  const v = obj?.thermo ?? obj?.cold_heat ?? 0;
  return v === -1 || v === 0 || v === 1 ? v : 0;
}

export function normalizeResilience(obj) {
  const v = obj?.resilience ?? 0;
  return v === -1 || v === 0 || v === 1 ? v : 0;
}

export function getCoreLabel(code) {
  return CORE_LABELS[code] || CORE_LABELS.brake_batt_standard;
}

export function getSubLabels(codes) {
  if (!Array.isArray(codes)) return [];
  return codes
    .map((c) => {
      const v = SUB_LABELS[c];
      if (!v) return null;
      return { code: c, ...v };
    })
    .filter(Boolean);
}

export function getMeridianLine(code) {
  if (!code) return null;
  return MERIDIAN_LINES[code] || null;
}
