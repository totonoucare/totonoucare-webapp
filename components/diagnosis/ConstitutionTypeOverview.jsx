import { CoreIllust } from "@/components/illust/core";
import { CORE_LABELS } from "@/lib/diagnosis/v2/labels";
import { typePositions } from "@/lib/diagnosis/v2/typeDisplay";

const reactions = {
  accel: "負担がかかると、体に力が入り、動きに勢いがつきやすい傾向です。",
  brake: "負担がかかると、体が動きを抑え、ペースが落ちやすい傾向です。",
};

function ReactionBar({ position, direction }) {
  const brake = direction === "brake";
  return (
    <div role="img" aria-label={brake ? "ブレーキ優位" : "アクセル優位"}>
      <div className="mx-2 flex h-6 items-center">
        <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-[#5CA994] via-[#E4EDE7] to-[#DA9650]">
          <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-y-1/2 bg-[#879E94]" />
          <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_1px_4px_#26463D40]"
            style={{ left: position + "%", background: brake ? "#206F5E" : "#A45A17" }} />
        </div>
      </div>
      <div className="flex justify-between text-[11px] font-bold leading-5">
        <span className={brake ? "text-[#206F5E]" : "text-slate-500"}>ブレーキ</span>
        <span className={brake ? "text-slate-500" : "text-[#945216]"}>アクセル</span>
      </div>
    </div>
  );
}

function ReserveBattery({ position, label }) {
  return (
    <div className="text-[#825821]" role="img" aria-label={"体力 " + label}>
      <div className="flex h-6 items-center pr-1">
        <div className="flex h-[18px] flex-1 gap-0.5 rounded-[5px] border-[1.5px] border-[#B3884E] p-[2px]">
          {Array.from({ length: 10 }, (_, index) => (
            <span className="flex-1 overflow-hidden rounded-[1px] bg-[#F4EDE2]" key={index}>
              <span className="block h-full bg-[#C48A39]" style={{width: Math.min(100, Math.max(0, position * 10 - index * 100)) + "%"}} />
            </span>
          ))}
        </div>
        <span className="ml-px h-2 w-[3px] rounded-r-sm bg-[#B3884E]" />
      </div>
      <div className="text-[11px] font-bold leading-5">{label}</div>
    </div>
  );
}

export default function ConstitutionTypeOverview({ coreCode, axes }) {
  const code = Object.hasOwn(CORE_LABELS, coreCode) ? coreCode : "brake_batt_standard";
  const [reaction, reserve] = code.split("_batt_");
  const core = CORE_LABELS[code];
  const positions = typePositions(axes);
  const reserveLabel = {small: "少なめ", standard: "中くらい", large: "充実"}[reserve];
  return (
    <div className="mt-5 space-y-4 text-left" data-constitution-type-overview>
      <div className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-3 rounded-[24px] bg-[#EFF7F2] px-3 py-3 min-[380px]:grid-cols-[96px_minmax(0,1fr)]">
        <div className="aspect-square rounded-[20px] bg-white/90 p-1.5">
          <CoreIllust code={code} title={core.title} className="h-full w-full object-contain" />
        </div>
        <p className="text-[13px] font-medium leading-[1.8] text-[#26463D]">{core.tcm_hint}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 min-[380px]:gap-5" aria-label="体質タイプの2つの軸">
        <div>
          <dt className="text-[13px] font-black text-[#24564C]">刺激への反応</dt>
          <dd className="mt-1 space-y-1.5">
            {positions.reaction !== null && <ReactionBar position={positions.reaction} direction={reaction} />}
            <p className="text-xs leading-5 text-slate-600">{reactions[reaction]}</p>
          </dd>
        </div>
        <div>
          <dt className="text-[13px] font-black text-[#24564C]">体力</dt>
          <dd className="mt-1 space-y-1.5">
            {positions.reserve !== null && <ReserveBattery position={positions.reserve} label={reserveLabel} />}
            <p className="text-xs leading-5 text-slate-600">普段の疲れやすさと、ひと晩休んでどれくらい回復するかが目安です。</p>
          </dd>
        </div>
      </dl>
    </div>
  );
}
