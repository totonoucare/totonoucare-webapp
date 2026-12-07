import { useState } from "react";
import Link from "next/link";
import { goalOptions, goalProjection } from "@/lib/diagnosis/v2/goals";

const labels = {
  qi_deficiency: "気の不足", qi_stagnation: "気の滞り", blood_deficiency: "血の不足",
  blood_stasis: "血の滞り", fluid_deficiency: "潤いの不足", fluid_damp: "水分の滞り",
};

export default function ConstitutionGoals({ resultId, answers, computed, createdAt, token, savedGoal, previous, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const options = goalOptions(answers);
  const goal = goalProjection(answers, savedGoal);
  const previousGoal = previous && goalProjection(previous.answers, previous.goal);
  const checkDate = new Date(createdAt);
  const recheck = new Date(checkDate.getTime());
  recheck.setUTCMonth(recheck.getUTCMonth() + 3, 1);
  const lastDay = new Date(Date.UTC(recheck.getUTCFullYear(), recheck.getUTCMonth() + 1, 0)).getUTCDate();
  recheck.setUTCDate(Math.min(checkDate.getUTCDate(), lastDay));

  async function save(value) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/diagnosis/v2/events/${encodeURIComponent(resultId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ goal: value || null }),
      });
      if (!res.ok) throw new Error();
      onSaved(value || null);
    } catch { setError("目標を保存できませんでした。もう一度お試しください。"); }
    finally { setSaving(false); }
  }

  return <section className="space-y-4">
    <h3 className="text-lg font-black">次のチェックまでの目標</h3>
    {previousGoal && <p className="rounded-xl bg-[#EFF7F2] p-3 text-sm">前回の目標「{previousGoal.label}」<br />
      {labels[previousGoal.material]}　前回 {previous.scores[previousGoal.material]} ／ 目標 {previousGoal.target} ／ 今回 {computed.material_scores[previousGoal.material]}</p>}
    {options.length > 0 && <label className="block text-sm font-bold">どう過ごせるようになりたい？
      <select className="mt-2 w-full rounded-xl border bg-white p-3" disabled={saving} value={savedGoal || ""} onChange={e => save(e.target.value)}>
        <option value="">目標を選ぶ</option>{options.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select></label>}
    {error && <p role="alert">{error}</p>}
    {goal && <p className="text-sm">頻度が「{goal.currentLabel}」から「{goal.nextLabel}」になった場合の目安は、{labels[goal.material]} {goal.target}点です。</p>}
    <h4 className="font-bold">今回の気・血・水の傾向</h4>
    {Object.entries(labels).map(([key, label]) => {
      const value = computed?.material_scores?.[key];
      if (!Number.isFinite(value)) return null;
      return <div key={key} className="text-sm"><div className="flex justify-between"><span>{label}</span>
        <span>{value} / 100 {goal?.material === key && `・目標 ${goal.target}`}</span></div>
        <div className="relative mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#60aa95]" style={{ width: value + "%" }} />
          {goal?.material === key && <span className="absolute -top-1 h-4 border-l-2 border-black" style={{ left: goal.target + "%" }} />}</div></div>;
    })}
    <p className="text-xs text-slate-600">点数はチェックの回答から見た傾向です。{Number.isFinite(+recheck) && `次のチェックの目安は${recheck.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}です。`}</p>
    <Link href="/check/run" className="inline-block py-2 font-bold text-[#24564C] underline">もう一度体質をチェックする</Link>
  </section>;
}
