import { buildWeatherGuide } from "../diagnosis/v2/weatherGuide.js";
import { buildEnvironmentFactorRows, MOST_OF_DAY_HOURS } from "./environmentFactorPresentation.js";

export function isAllDayEnvironmentPeriod(period) {
  return Boolean(period?.full_day || period?.hours >= MOST_OF_DAY_HOURS);
}

export function environmentPeriodLabel(period) {
  if (period.full_day) return "一日を通して";
  return isAllDayEnvironmentPeriod(period) ? "ほぼ一日" : period.time;
}

function isMinorContinuation(caution, entries) {
  const { factors, lead, otherPeriods } = caution;
  if (caution.urgent || factors?.length !== 1 || otherPeriods.length
    || !(lead?.hours > 0 && lead.hours <= 24 - MOST_OF_DAY_HOURS)) return false;
  const [factor] = factors;
  const metric = { cold: "temp_min_c", heat: "temp_max_c", dry: "dew_min_c", damp: "dew_max_c" }[factor];
  if (!Number.isFinite(lead[metric])) return false;
  return entries.some(entry => {
    if (entry.urgent || entry.factors?.length < 2 || !entry.factors?.includes(factor)
      || !isAllDayEnvironmentPeriod(entry.lead) || !Number.isFinite(entry.lead[metric])) return false;
    // Preserve a short period when it adds a more pronounced condition.
    return factor === "cold" || factor === "dry"
      ? lead[metric] >= entry.lead[metric]
      : lead[metric] <= entry.lead[metric];
  });
}

export function buildEnvironmentPresentation(cautions, constitution) {
  const sensitivities = new Set(constitution?.core_code
    ? buildWeatherGuide({ computed: constitution }).environmentKeys
    : []);
  const entries = cautions.map(caution => {
    const periods = (caution.periods || []).slice().sort((a, b) => b.strength - a.strength || b.hours - a.hours);
    const lead = periods[0];
    const sensitivity = (caution.factors || []).find(key => sensitivities.has(key));
    const urgent = caution.level === "critical" || caution.level === "high";
    const priority = (lead?.strength || 0) + Math.min(24, lead?.hours || 0) / 12 + (sensitivity ? 2 : 0);
    return {
      ...caution, lead, urgent, priority, sensitivity,
      otherPeriods: periods.slice(1),
    };
  }).sort((a, b) => {
    const severity = entry => entry.level === "critical" ? 2 : entry.urgent ? 1 : 0;
    return severity(b) - severity(a) || b.priority - a.priority;
  });
  const hasExtremeHeat = entries.some(entry => entry.key === "extreme_heat_35" || entry.key === "extreme_heat_40");
  const hasExtremeCold = entries.some(entry => entry.key === "extreme_cold");
  const active = entries.filter(entry =>
    !(hasExtremeHeat && entry.key === "heat") && !(hasExtremeCold && entry.key === "cold")
    && !isMinorContinuation(entry, entries));
  const urgent = active.filter(entry => entry.urgent);
  const regular = active.filter(entry => !entry.urgent);
  const primary = regular[0]?.priority >= 2.5 ? regular[0] : null;
  return {
    featured: primary ? [...urgent, primary] : urgent,
    additional: regular.filter(entry => entry !== primary),
    factorRows: buildEnvironmentFactorRows(cautions),
  };
}

function environmentAdvice(caution) {
  if (!caution?.lead || caution.urgent) return "";
  const { key, lead, sensitivity } = caution;
  const morning = lead.scene === "morning";
  const aroundSleep = lead.scene === "sleep" || lead.scene === "evening";
  const protectFromCold = sensitivity === "cold" || (Number.isFinite(lead.temp_min_c) && lead.temp_min_c <= 10);
  const coolerTime = sensitivity === "heat" || lead.temp_max_c >= 32;

  switch (key) {
    case "cold":
      if (aroundSleep) return "冷え込む時間があるから、寝る部屋が寒ければ寝具を調節できるようにしておこう。";
      if (protectFromCold) return "外へ出るなら、首元や手足が冷えにくい服を選んでおこう。";
      return morning
        ? "朝に出かけるなら、さっと羽織れるものがあるとよさそう。"
        : "外で過ごすなら、脱ぎ着しやすい服を選んでおこう。";
    case "cold_dry":
      if (aroundSleep) return "寝る部屋が寒ければ寝具を調節して、暖房を使うときは風が顔に当たらないようにしてみて。";
      return morning
        ? "朝に出かけるなら、羽織れるものと、喉が乾いたときの飲み物を用意しておこう。"
        : "外では脱ぎ着しやすい服にして、暖房の風で目や喉が乾くなら風向きを変えてみて。";
    case "cold_damp":
      return morning || lead.scene === "sleep"
        ? "起きたときに羽織れるものを手元に置いて、服や寝具が湿っていたら乾いたものに替えてみて。"
        : "冷えやすい時間に外へ出るなら、服が湿ったときに替えられるものがあるとよさそう。";
    case "heat":
    case "humid_heat":
    case "heat_dry":
      if (aroundSleep) return "休む部屋が暑く感じられたら、寝る前に冷房などで調節しておこう。";
      if (key === "heat_dry") return "暑くて空気が乾く時間に出かけるなら、飲み物と涼める場所を先に用意しておこう。";
      if (key === "humid_heat") return "蒸し暑い時間に外へ出るなら、風通しのいい服を選んで、途中で涼める場所を見ておこう。";
      return coolerTime
        ? "外での用事は涼しい時間に動かせるか、予定を見てみよう。"
        : "暑い時間に外へ出るなら、途中で涼める場所を見ておこう。";
    case "damp":
      if (morning || aroundSleep) return "起きたときに寝具や服の湿りが気になったら、乾いたものに替えてみて。";
      return sensitivity === "damp"
        ? "湿気が気になる時間に座りっぱなしになりそうなら、途中で少し足を動かす時間をつくっておこう。"
        : "服が蒸れやすい時間に出かけるなら、乾きやすい服があるとよさそう。";
    case "dry":
      if (aroundSleep) return "寝る前に目や喉の乾きが気になったら、部屋の湿度や暖房の風向きを見てみて。";
      return sensitivity === "dry" || (Number.isFinite(lead.dew_min_c) && lead.dew_min_c <= 3)
        ? "空気が乾く時間に出かけるなら、喉が乾いたときに飲めるものを持っておこう。"
        : "目や喉の乾きが気になったら、送風が顔に当たらない向きにしてみて。";
    default:
      return "";
  }
}

function pressureAdvice({ state, windows }, coreCode) {
  if (state !== "attention") return "";
  const window = windows[0];
  if (!window) return "気圧が大きく動きそうだから、用事の合間にひと息つける時間をつくっておこう。";
  const change = `気圧が${window.direction === "up" ? "上がる" : "下がる"}${window.time}`;
  return coreCode?.endsWith("_small")
    ? `${change}に用事が続くなら、間に座ってひと息つける時間をつくっておこう。`
    : `${change}に予定が詰まっていたら、動かせる用事は別の時間にしてみよう。`;
}

export function buildWeatherAdvice({ pressure, caution, coreCode }) {
  const pressureCopy = pressureAdvice(pressure, coreCode);
  if (pressureCopy && isAllDayEnvironmentPeriod(caution?.lead)) return pressureCopy;
  const advice = environmentAdvice(caution) + pressureCopy;
  if (advice || caution) return advice;
  return pressure.state === "unavailable"
    ? "この日は気圧の予報データがまだそろっていないよ。"
    : "この日は、いつものペースで予定を立ててよさそう。";
}
