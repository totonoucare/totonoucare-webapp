import { useState } from "react";
import Link from "next/link";
import { goalOptions, goalProjection } from "@/lib/diagnosis/v2/goals";
import { MATERIAL_SCORE_LABELS } from "@/lib/diagnosis/v2/labels";

export default function ConstitutionGoals({
  resultId, answers, computed, createdAt, token, savedGoal, goal, previous, onSaved, food, children,
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const options = goalOptions(answers);
  const currentScore = computed.material_scores?.[goal?.material];
  const previousGoal = previous && goalProjection(previous.answers, previous.goal);
  const checkDate = new Date(Date.parse(createdAt) + 9 * 60 * 60 * 1000);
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
      {MATERIAL_SCORE_LABELS[previousGoal.material]}　前回 {previous.scores[previousGoal.material]} ／ 目安 {previousGoal.target} ／ 今回 {computed.material_scores[previousGoal.material]}</p>}
    {options.length > 0 && <label className="block text-sm font-bold">どう過ごせるようになりたい？
      <select className="mt-2 w-full rounded-xl border bg-white p-3" disabled={saving} value={savedGoal || ""} onChange={e => save(e.target.value)}>
        <option value="">目標を選ぶ</option>{options.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select></label>}
    {error && <p role="alert">{error}</p>}
    {goal && Number.isFinite(currentScore) && (
      <div className="rounded-[20px] bg-[#EFF7F2] p-4 text-sm text-[#24473B]">
        <h4 className="font-bold">目標に関係する傾向</h4>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-bold">{MATERIAL_SCORE_LABELS[goal.material]}</span>
          <span className="tabular-nums">現在 {currentScore} → 目安 {goal.target}</span>
        </div>
        <div aria-hidden="true" className="relative mt-3 h-2 rounded-full bg-[#D9E7DF]">
          <div className="h-full rounded-full bg-[#5B9B88]" style={{ width: currentScore + "%" }} />
          <span className="absolute -top-1 h-4 border-l-2 border-[#24473B]" style={{ left: goal.target + "%" }} />
        </div>
        <p className="mt-3 text-xs leading-5 text-[#39594D]">次のチェックで頻度を「{goal.currentLabel}」から「{goal.nextLabel}」と答えた場合の換算目安です。</p>
      </div>
    )}
    {goal && (
      <div className="rounded-[20px] bg-slate-50 p-4">
        <h4 className="text-sm font-bold">日常で意識すること</h4>
        <p className="mt-2 text-sm leading-6 text-slate-700">{goal.dailyAction}</p>
      </div>
    )}
    {food && (
      <section className="rounded-[20px] bg-[#FBF6E9] p-4 text-[#56421E]">
        <p className="text-xs font-bold">目標に合わせた食べるケア</p>
        <h4 className="mt-1 font-bold">{food.meal_example}</h4>
        <p className="mt-2 text-sm leading-6">{food.preparation}</p>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-bold">「{food.goal_material_label}」に合わせた選び方</summary>
          <p className="mt-2 leading-6">{food.public_reason}</p>
          {food.theory_details?.slice(-1).map(item => <p key={item.label} className="mt-1 leading-6">{item.text}</p>)}
        </details>
      </section>
    )}
    {children}
    <div className="border-t border-slate-100 pt-4">
      <h4 className="font-bold">次の体質チェック</h4>
      {Number.isFinite(+recheck) && <p className="mt-1 text-sm text-slate-600">{recheck.toLocaleDateString("ja-JP", { timeZone: "UTC" })}ごろ</p>}
      <Link href="/check/run" className="mt-1 inline-block py-2 text-sm font-bold text-[#24564C] underline">もう一度体質をチェックする</Link>
    </div>
  </section>;
}
