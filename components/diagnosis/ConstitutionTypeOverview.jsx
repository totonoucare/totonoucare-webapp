import { CoreIllust } from "@/components/illust/core";
import { CORE_LABELS } from "@/lib/diagnosis/v2/labels";

const reactions = {
  accel: "アクセルは、外からの刺激に対して力を出したり、動きを加速させたりする方向の反応です。",
  brake: "ブレーキは、外からの刺激に対して動きを抑え、身を守る方向の反応です。",
};

const reserves = {
  small: "活動に使える力を消耗しやすく、休んで取り戻す時間が必要になりやすい傾向です。",
  standard: "普段の活動は保ちやすく、負担が続くと回復に時間がかかることがあります。",
  large: "活動に使える力にゆとりがあり、負担があっても動き続けやすい傾向です。",
};

export default function ConstitutionTypeOverview({ coreCode, notes }) {
  const code = Object.hasOwn(CORE_LABELS, coreCode) ? coreCode : "brake_batt_standard";
  const [reaction, reserve] = code.split("_batt_");
  const core = CORE_LABELS[code];

  return (
    <div className="mt-6 space-y-4 text-left" data-constitution-type-overview>
      <div className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3 rounded-[24px] bg-[#EFF7F2] px-3 py-4 min-[380px]:grid-cols-[104px_minmax(0,1fr)]">
        <div className="aspect-square rounded-[20px] bg-white/90 p-1.5">
          <CoreIllust code={code} title={core.title} className="h-full w-full object-contain" />
        </div>
        <p className="text-[13px] font-medium leading-[1.8] text-[#26463D]">{core.tcm_hint}</p>
      </div>
      <dl className="grid gap-3 min-[380px]:grid-cols-2 min-[380px]:gap-4" aria-label="体質タイプの2つの軸">
        <div className="border-l-2 border-[#9DCCBA] pl-3">
          <dt className="text-[12px] font-black text-[#24564C]">外からの刺激への反応</dt>
          <dd className="mt-1 text-[12px] leading-[1.75] text-slate-600">{notes?.reactionNote || reactions[reaction]}</dd>
        </div>
        <div className="border-l-2 border-[#D5B66F] pl-3">
          <dt className="text-[12px] font-black text-[#24564C]">体力</dt>
          <dd className="mt-1 text-[12px] leading-[1.75] text-slate-600">{notes?.reserveNote || reserves[reserve]}</dd>
        </div>
      </dl>
    </div>
  );
}
