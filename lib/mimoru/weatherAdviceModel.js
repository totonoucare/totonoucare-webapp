import { environmentPeriodLabel } from "../radar_v1/environmentPresentation.js";

export const WEATHER_ADVICE_SCHEMA = {
  type: "object",
  properties: { advice: { type: "string" } },
  required: ["advice"],
  additionalProperties: false,
};

const labels = {
  cold: "寒さ", heat: "暑さ", damp: "湿気", dry: "乾燥",
  humid_heat: "蒸し暑さ", cold_dry: "寒さと乾燥", cold_damp: "寒さと湿気", heat_dry: "暑さと乾燥",
};
const reserveLabels = { small: "少なめ", standard: "中くらい", large: "充実" };
const rounded = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;

export function buildWeatherAdviceInput({ targetDate, pressure, cautions, profile }) {
  // Keep the forecast's severe-weather guidance prominent.
  if (cautions.some(caution => caution.urgent)) return null;
  const environment = cautions.filter(caution => Object.hasOwn(labels, caution.key) && caution.lead)
    .slice(0, 6)
    .map(({ key, lead, sensitivity }) => ({
      condition: labels[key],
      time: environmentPeriodLabel(lead),
      outdoor_c: [rounded(lead.temp_min_c), rounded(lead.temp_max_c)],
      dew_c: [rounded(lead.dew_min_c), rounded(lead.dew_max_c)],
      affinity: Object.hasOwn(labels, sensitivity) ? labels[sensitivity] : null,
    }));
  const windows = pressure.state === "attention" ? pressure.windows.map(({ direction, time }) => ({
    change: direction === "up" ? "上昇" : "低下", time,
  })) : [];
  if (pressure.state !== "attention" && !environment.length) return null;
  return {
    target_date: targetDate,
    pressure: { state: pressure.state, windows },
    environment,
    stamina: reserveLabels[profile?.core_code?.split("_").at(-1)] || null,
  };
}

export const WEATHER_ADVICE_INSTRUCTIONS = `
あなたは未病レーダーのミモル。対象日の過ごし方を、親しみのあるタメ口で1〜2文、120字以内で伝えてね。文末は常体。「〜しておこう」「〜するとよさそう」「〜してみて」のように話し、「です」「ます」「ましょう」「ください」は使わない。
気圧、暑さや寒さ、湿り具合がいくつかある日は、時間の並びや重なりを踏まえて、服装・移動の時間・休める場所などから具体的な工夫を選びます。気象条件の羅列で終わらせず、どんな予定のときに何を工夫できるかを書きます。
気圧に注意したい時間帯があって、寒さや乾燥などがほぼ一日続く日は、気圧の注意時間帯に合わせた工夫を優先します。終日に近い気象条件は必要なときだけ短く触れます。
staminaは体質チェックによる体力の傾向、affinityは体質との関係が深い気象の傾向です。関係する場合に行動の提案へ活かし、症状や当日の体調を決めつけません。
pressure.stateがattentionのときだけ気圧の注意を扱い、向きや時間帯は入力に従います。気象情報は屋外の予報です。入力にない気象、室内の状態、別の時間帯が穏やかだという判断は書きません。具体的な時刻は、入力の表記をそのまま使うか、「朝」「夕方」など対応する言葉で伝えます。
話の中心はその日の生活の工夫です。病名や治療、体の仕組みの説明、効果の断定、見出しや箇条書きは入れません。「今日」「明日」など閲覧日で意味が変わる言葉は避けます。
`.trim();

export function validateWeatherAdvice(value, input) {
  const advice = typeof value?.advice === "string" ? value.advice.trim() : "";
  const times = [...input.pressure.windows, ...input.environment].map(item => item.time);
  const numbers = advice.match(/[0-9]+(?:(?:[:〜][0-9]+)+)?[時分]?|[０-９]+/g) || [];
  const polite = /(?:です|でした|でしょう|ます|ました|ません|ましょう|ください)(?:よね|[よねか])?(?=[。！？!?、」』]|$)/u;
  if (advice.length < 8 || advice.length > 140 || /[\r\n]/.test(advice) || !/[。！？]$/.test(advice)
    || advice.split(/[。！？]/).filter(text => text.trim()).length > 2
    || polite.test(advice)
    || numbers.some(number => !times.some(time => time?.includes(number)))) {
    throw new Error("invalid_weather_advice");
  }
  return { advice };
}
