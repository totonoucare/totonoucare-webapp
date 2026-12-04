import { buildForecastWeatherInfluences, formatWeatherInfluenceTime } from "../radar_v1/forecastPresentation.js";
import { DAILY_MOODS, normalizeCheckIn, symptomDescriptions } from "./symptoms.js";

const weatherPhrases = {
  気圧低下: "気圧が下がる見込みです",
  気圧上昇: "気圧が上がる見込みです",
  気圧変動: "気圧が変動する見込みです",
  気温低下: "気温が下がる見込みです",
  気温上昇: "気温が上がる見込みです",
  寒暖差: "寒暖差が出る見込みです",
  低温: "冷え込む見込みです",
  高温: "気温が高くなる見込みです",
  湿気: "湿度が高い見込みです",
  乾燥: "空気が乾燥する見込みです",
};

export function buildCheckInGreeting({ groups, signal, tomorrow, trial, yesterdayCheckIn, careReady }) {
  if (careReady && !tomorrow) {
    return { forecastNote: "", message: "今日の記録と予報をもとに、今日のケアを選びました。" };
  }

  const day = tomorrow ? "明日" : "今日";
  const context = trial ? `東京のお試し予報では、${day}は` : `${day}は`;
  const { state, primary, partial } = buildForecastWeatherInfluences(groups, { signal });
  const phrase = weatherPhrases[primary?.detailLabel];
  let forecastNote = "";
  if (phrase) {
    const time = formatWeatherInfluenceTime(primary.peakStart, primary.peakEnd);
    forecastNote = `${context}${time ? `${time}に` : ""}${phrase}。`;
  } else if (state === "calm" && !partial) {
    forecastNote = `${context}気圧・気温・湿度の影響が小さい見込みです。`;
  }

  if (tomorrow) {
    return {
      forecastNote,
      message: careReady
        ? "今夜できることと、明日の朝に取り入れやすいことを選びました。"
        : "明日の予報と体質から、今夜と明朝のケアを選んでいます。",
    };
  }

  const yesterday = normalizeCheckIn(yesterdayCheckIn);
  if (!yesterday) return { forecastNote, message: "今の調子はいかがですか？" };

  const [symptom] = symptomDescriptions(yesterday.symptoms);
  const mood = DAILY_MOODS.find(([key]) => yesterday.moods.includes(key))?.[1];
  const recorded = symptom || (mood ? `気分は${mood}` : "不調は特になし");
  return {
    forecastNote,
    message: `昨日は「${recorded}」と記録していました。今日はどうですか？`,
  };
}
