import { useState } from "react";
import Link from "next/link";
import { SubIllust } from "@/components/illust/sub";
import { goalOptions, goalProjection } from "@/lib/diagnosis/v2/goals";
import { MATERIAL_SCORE_LABELS } from "@/lib/diagnosis/v2/labels";

function GoalScoreRow({ label, score, tone }) {
  const isTarget = tone === "target";
  const barColor = isTarget ? "bg-[#4B907D]" : "bg-[#BC8642]";
  return (
    <div className="grid grid-cols-[4.4rem_3.2rem_minmax(0,1fr)] items-center gap-2.5">
      <dt className="text-xs font-bold text-[#3F544B]">{label}</dt>
      <dd className="contents">
        <span className={`justify-self-end rounded-lg px-1.5 py-0.5 text-[16px] font-black tabular-nums ${isTarget ? "bg-[#E4F1EA] text-[#245A4B]" : "bg-[#FBF0DA] text-[#754817]"}`}>{score}<span className="sr-only">点</span></span>
        <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-[#E6EDE7]">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: score + "%" }} />
        </div>
      </dd>
    </div>
  );
}

function GoalScoreCard({ goal, currentScore }) {
  const change = Math.round((goal.target - currentScore) * 10) / 10;
  return (
    <section className="rounded-[24px] border border-[#CFDFD3] bg-[#F3F8F3] p-4 text-[#24473B]" aria-labelledby="goal-material-title">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-white shadow-sm ring-1 ring-[#DDE8DF]">
            <SubIllust code={goal.material} size="sm" />
          </span>
          <div>
            <p className="text-[11px] font-bold text-[#526C5F]">目標に関係する傾向</p>
            <h4 id="goal-material-title" className="text-[17px] font-black leading-tight">{MATERIAL_SCORE_LABELS[goal.material]}</h4>
          </div>
        </div>
        {change < 0 && (
          <span className="rounded-full bg-[#D9EEE3] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#245A4B]">
            {Math.abs(change)}点下げる目安
          </span>
        )}
      </div>
      <dl className="mt-4 space-y-2.5 rounded-[16px] bg-white/90 px-3 py-3 ring-1 ring-[#DFEBE2]">
        <GoalScoreRow label="今回" score={currentScore} tone="current" />
        <GoalScoreRow label="次の目安" score={goal.target} tone="target" />
      </dl>
      <p className="mt-3 text-xs leading-5 text-[#526C5F]">次のチェックで「{goal.currentLabel}」から「{goal.nextLabel}」に変わった場合の換算値です。</p>
    </section>
  );
}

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
    {goal && Number.isFinite(currentScore) && Number.isFinite(goal.target) && (
      <GoalScoreCard goal={goal} currentScore={currentScore} />
    )}
    {goal?.habit && (
      <section className="rounded-[20px] border border-[#E0E9E3] bg-[#F9FBF9] p-4">
        <p className="text-[11px] font-bold text-[#426758]">次のチェックまでに変える習慣</p>
        <h4 className="mt-1 text-base font-black leading-6 text-slate-900">{goal.habit.title}</h4>
        <p className="mt-2 text-sm leading-6 text-slate-700">{goal.habit.why}</p>
        <p className="mt-2 text-sm leading-6 text-slate-700">{goal.habit.practice}</p>
      </section>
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
