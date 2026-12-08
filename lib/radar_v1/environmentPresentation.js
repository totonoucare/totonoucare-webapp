import { buildWeatherGuide } from "../diagnosis/v2/weatherGuide.js";

const PROFILE_ADVICE = {
  cold: "冷えやすさが気になる方は、朝や移動の後に手足の冷えを確かめましょう。",
  heat: "熱がこもりやすい傾向を踏まえ、ほてりを感じたら涼しい場所で早めに休みましょう。",
  damp: "湿気が気になる日は、長く座ったあとに足の重さを確かめ、同じ姿勢が続く前に一度立ってみましょう。",
  dry: "目や喉の乾きが気になる方は、長く過ごす場所の湿度や送風の向きを確認しましょう。",
};

export function buildEnvironmentPresentation(cautions, constitution) {
  const sensitivities = new Set(constitution?.core_code
    ? buildWeatherGuide({ computed: constitution }).environment.map(item => item.key)
    : []);
  const entries = cautions.map(caution => {
    const periods = (caution.periods || []).slice().sort((a, b) => b.strength - a.strength || b.hours - a.hours);
    const lead = periods[0];
    const sensitivity = (caution.factors || []).find(key => sensitivities.has(key));
    const urgent = caution.level === "critical" || caution.level === "high";
    const priority = (lead?.strength || 0) + Math.min(24, lead?.hours || 0) / 12 + (sensitivity ? 2 : 0);
    return {
      ...caution, lead, urgent, priority,
      otherPeriods: periods.slice(1),
      personalAdvice: !urgent && sensitivity ? PROFILE_ADVICE[sensitivity] : null,
    };
  }).sort((a, b) => {
    const severity = entry => entry.level === "critical" ? 2 : entry.urgent ? 1 : 0;
    return severity(b) - severity(a) || b.priority - a.priority;
  });
  const hasExtremeHeat = entries.some(entry => entry.key === "extreme_heat_35" || entry.key === "extreme_heat_40");
  const hasExtremeCold = entries.some(entry => entry.key === "extreme_cold");
  const active = entries.filter(entry =>
    !(hasExtremeHeat && entry.key === "heat") && !(hasExtremeCold && entry.key === "cold"));
  const urgent = active.filter(entry => entry.urgent);
  const regular = active.filter(entry => !entry.urgent);
  const primary = regular[0]?.priority >= 2.5 ? regular[0] : null;
  return { featured: primary ? [...urgent, primary] : urgent, additional: regular.filter(entry => entry !== primary) };
}
