import Link from "next/link";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";
import { MATERIAL_SCORE_LABELS } from "@/lib/diagnosis/v2/labels";
import ConstitutionMaterialChart from "./ConstitutionMaterialChart";

const TOKYO_DATE = new Intl.DateTimeFormat("ja-JP", { dateStyle: "long", timeZone: "Asia/Tokyo" });

function recheckDate(createdAt) {
  const date = new Date(Date.parse(createdAt) + 9 * 60 * 60 * 1000);
  if (!Number.isFinite(+date)) return null;
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + 3, 1);
  const endOfMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, endOfMonth));
  return new Intl.DateTimeFormat("ja-JP", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

function displayScore(score) {
  return Number.isFinite(score) ? Math.round(score) : "—";
}

export function ConstitutionReview({ previous, scores }) {
  if (!previous?.scores) return null;
  const date = new Date(previous.created_at);
  const hasTarget = Boolean(previous.target_scores);
  return (
    <section className="mb-6 rounded-[22px] border border-[#DCEAE1] bg-[#F4F9F6] px-4 py-3.5" aria-labelledby="constitution-review-title">
      <div className="flex items-center gap-2.5">
        <GuideBotAvatar className="h-9 w-9 shrink-0" mood="insight" />
        <div>
          <h4 id="constitution-review-title" className="text-sm font-black text-[#24473B]">前回からの変化</h4>
          {Number.isFinite(+date) && <p className="mt-0.5 text-xs text-[#4C6358]">前回のチェック {TOKYO_DATE.format(date)}</p>}
        </div>
      </div>
      <p className="mt-2.5 text-sm leading-6 text-[#254D41]">{previous.review}</p>
      <details className="mt-3 border-t border-[#DFEBE3] pt-2">
        <summary className="cursor-pointer py-1 text-xs font-bold text-[#315C4F]">{hasTarget ? "前回の目安と点数を見る" : "前回と今回の点数を見る"}</summary>
        <table className="mt-2 w-full table-auto text-xs text-[#31554A]">
          <thead>
            <tr className="text-right">
              <th scope="col" className="sr-only">傾向</th>
              <th scope="col" className="px-1 py-1.5">前回</th>
              {hasTarget && <th scope="col" className="px-1 py-1.5">目安</th>}
              <th scope="col" className="px-1 py-1.5">今回</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(MATERIAL_SCORE_LABELS).map(([key, label]) => (
              <tr key={key} className="border-t border-[#E1EBE4] text-right tabular-nums">
                <th scope="row" className="py-1.5 text-left font-medium">{label}</th>
                <td className="px-1 py-1.5">{displayScore(previous.scores[key])}</td>
                {hasTarget && <td className="px-1 py-1.5">{displayScore(previous.target_scores[key])}</td>}
                <td className="px-1 py-1.5 font-bold">{displayScore(scores?.[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

export default function ConstitutionPlan({ plan, scores, targetScores, createdAt, food, children }) {
  const nextCheck = recheckDate(createdAt);
  return (
    <div className="space-y-6">
      <section aria-labelledby="constitution-plan-title">
        <h3 id="constitution-plan-title" className="text-lg font-black text-slate-900">次に目指すバランス</h3>
        <p className="mt-2 text-sm font-bold leading-6 text-[#275648]">{plan.title}</p>
        <div className="mt-3">
          <ConstitutionMaterialChart scores={scores} highlighted={plan.focus}
            comparison={targetScores ? { label: "次の目安", scores: targetScores } : null} />
          {targetScores && (
            <dl className="-mt-2 grid gap-1.5 text-sm text-[#31574C]">
              {plan.focus.map(key => (
                <div key={key} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-[#F4F8F5] px-3 py-1.5">
                  <dt className="font-bold">{MATERIAL_SCORE_LABELS[key]}</dt>
                  <dd className="tabular-nums">{displayScore(scores?.[key])} <span aria-label="から">→</span> <strong>{displayScore(targetScores[key])}</strong></dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {plan.tracking.length > 0 && (
        <section className="rounded-[20px] bg-[#F5F9F6] p-4" aria-labelledby="constitution-tracking-title">
          <h3 id="constitution-tracking-title" className="text-sm font-black text-[#2B5649]">生活の中で見る変化</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
            {plan.tracking.map(item => <li key={item.key}>{item.experience}{targetScores ? "が減る" : "の頻度"}</li>)}
          </ul>
        </section>
      )}

      <section aria-labelledby="constitution-habit-title">
        <h3 id="constitution-habit-title" className="text-lg font-black text-slate-900">あなたの体質に合う整え方</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">{plan.reason}</p>
        {plan.habit && (
          <div className="mt-3 rounded-[20px] border border-[#E0E9E3] bg-[#F9FBF9] p-4">
            <p className="text-xs font-bold text-[#426758]">続けてみる習慣</p>
            <h4 className="mt-1 text-base font-black leading-6 text-slate-900">{plan.habit.title}</h4>
            <p className="mt-2 text-sm leading-6 text-slate-700">{plan.habit.practice}</p>
          </div>
        )}
      </section>

      <div className="space-y-4" data-mimoru-care-connections>
        {food && (
          <section className="rounded-[20px] bg-[#FBF6E9] p-4 text-[#56421E]">
            <p className="text-xs font-bold">食べるケア</p>
            <h3 className="mt-1 font-bold">{food.meal_example}</h3>
            <p className="mt-2 text-sm leading-6">{food.preparation}</p>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-bold">この組み合わせを選んだ理由</summary>
              <p className="mt-2 leading-6">{food.public_reason}</p>
              {food.theory_details?.slice(-1).map(item => <p key={item.label} className="mt-1 leading-6">{item.text}</p>)}
            </details>
          </section>
        )}
        {children}
      </div>

      <section className="border-t border-[#DFEBE3] pt-4" aria-labelledby="constitution-recheck-title">
        <h3 id="constitution-recheck-title" className="font-black text-slate-900">次の体質チェック</h3>
        {nextCheck && <p className="mt-1 text-sm font-bold text-[#31574C]">{nextCheck}ごろ</p>}
        {plan.tracking.length > 0 && <p className="mt-1 text-sm leading-6 text-slate-600">次は、{plan.tracking.map(item => item.name).join("・")}の変化を見ていきます。</p>}
        <Link href="/check/run" className="mt-2 inline-flex min-h-11 items-center rounded-xl border border-[#CCDCD3] px-3 text-sm font-bold text-[#24564C]">もう一度体質をチェックする</Link>
      </section>
    </div>
  );
}
