import { MATERIAL_SCORE_LABELS } from "@/lib/diagnosis/v2/labels";

const PAIRS = [
  ["qi_deficiency", "qi_stagnation", "#32816F"],
  ["blood_deficiency", "blood_stasis", "#B2585B"],
  ["fluid_deficiency", "fluid_damp", "#457FAA"],
];

export default function ConstitutionMaterialBars({ scores, previous }) {
  if (!PAIRS.every(([a, b]) => [a, b].every(key => Number.isFinite(scores?.[key])))) return null;
  return (
    <div className="mb-5 space-y-4 rounded-[22px] bg-[#F7FAF9] p-4 ring-1 ring-[#E1EBE5]">
      {PAIRS.map(([left, right, color]) => (
        <div key={left} className="grid grid-cols-2 gap-x-4">
          {[left, right].map(key => (
            <div key={key}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-xs font-bold text-slate-800">
                <span>{MATERIAL_SCORE_LABELS[key]}</span>
                <strong className="text-base tabular-nums">{Math.round(scores[key])}</strong>
              </div>
              <div className="relative mt-1 h-2 rounded-full bg-[#E3EBE9]" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: scores[key] + "%", backgroundColor: color }} />
                {Number.isFinite(previous?.[key]) && <span className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-600 ring-1 ring-white" style={{ left: previous[key] + "%" }} />}
              </div>
            </div>
          ))}
        </div>
      ))}
      <p className="text-xs leading-5 text-slate-600">数値が高いほど、その傾向が強く出ています。{previous && "縦線は前回の値です。"}</p>
    </div>
  );
}
