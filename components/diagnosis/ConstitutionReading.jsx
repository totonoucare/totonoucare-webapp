import InsightPanel from "@/components/mimoru/InsightPanel";
import { FIVE_FUNCTIONS } from "@/lib/diagnosis/v2/fiveFunctions";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";

// Equal radii: a highlighted vertex names a traditional interpretation,
// not an estimate for any organ, including those we did not ask about.
const POSITIONS = [[150, 26], [233, 85], [202, 174], [98, 174], [67, 85]];

const MATERIAL_LINKS = {
  qi_deficiency: "脾が食事から活動の力をつくる働き",
  fluid_damp: "脾が水分を運ぶ働き",
  qi_stagnation: "肝が気の巡りを支える働き",
  blood_deficiency: "肝が血を蓄え、目を養う働き",
};

function FunctionMap({ names }) {
  return (
    <svg viewBox="0 0 300 222" className="mx-auto block w-full max-w-[320px] font-bold"
      role="img" aria-label={FIVE_FUNCTIONS.map(({ name, role }) =>
        (names.includes(name) ? "今回の注目項目 " : "") + name + "、" + role).join("。")}>
      <polygon points={POSITIONS.map(point => point.join(",")).join(" ")}
        fill="#E7F2EC" stroke="#BDD9CB" strokeWidth="2" />
      {names.length === 2 && <polyline
        points={names.map(name => POSITIONS[FIVE_FUNCTIONS.findIndex(item => item.name === name)].join(",")).join(" ")}
        stroke="#508875" strokeWidth="3" strokeLinecap="round" strokeDasharray="3 5" fill="none" />}
      {FIVE_FUNCTIONS.map(({ name, role, color }, index) => {
        const [x, y] = POSITIONS[index];
        const active = names.includes(name);
        return (
          <g key={name} transform={`translate(${x} ${y})`} textAnchor="middle">
            {active && <circle r="24" stroke={color} fill="white" strokeWidth="1.5" />}
            <circle r={active ? 21 : 18} fill={active ? color : "white"} stroke={active ? color : "#C9DBD4"} />
            <text y="6" fontSize="18" fill={active ? "white" : "#50675F"}>{name}</text>
            <text y="40" fontSize="13" stroke="#F5FAF7" strokeWidth="4" paintOrder="stroke"
              fill={active ? color : "#516760"}>{role}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function ConstitutionReading({ reading, finding, insight, context, onCare }) {
  if (!reading && !finding && !insight?.available) return null;
  const { names = [], materialLabels = [] } = reading || {};
  const pending = insight?.available && insight.loading && !insight.data;
  const title = reading?.title || (insight?.available ? "ミモルの見立て" : finding?.title);
  const fallback = reading?.text || finding?.body;
  return (
    <section aria-labelledby="reading-title" className="space-y-4">
      <div className="rounded-[22px] bg-[#F4F9F6] p-4 ring-1 ring-[#DBEAE1]">
        <div className="flex items-center gap-2.5">
          <GuideBotAvatar mood={pending ? "thinking" : "insight"} className="h-10 w-10 shrink-0" />
          <h3 id="reading-title" className="text-base font-black leading-6 text-[#1B473F]">{title}</h3>
        </div>
        <div className="mt-3 text-sm leading-6 text-[#264D42]">
          {insight?.available ? (
            <InsightPanel insight={insight} context={context} embedded
              fallback={pending ? null : fallback} />
          ) : <p>{fallback}</p>}
        </div>
        {names.length > 0 && (
          <details className="group mt-3 border-t border-[#D7E7DE]">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 pt-3 text-xs font-bold text-[#28594E] [&::-webkit-details-marker]:hidden">
              <span className="flex shrink-0 gap-1">
                {names.map(name => <span key={name} className="grid h-7 w-7 place-items-center rounded-full text-sm text-white"
                  style={{ backgroundColor: FIVE_FUNCTIONS.find(item => item.name === name).color }}>{name}</span>)}
              </span>
              <span className="grow leading-5">{materialLabels.length ? materialLabels.join("・") + "との関係" : "五臓の働きを見る"}</span>
              <span aria-hidden="true" className="text-base group-open:rotate-180">⌄</span>
            </summary>
            <div className="mt-3">
              <FunctionMap names={names} />
              {reading.materials.length > 0 && (
                <dl className="mt-2 space-y-2 text-xs leading-5 text-[#264D42]">
                  {reading.materials.map((key, i) => (
                    <div key={key} className="flex gap-3">
                      <dt className="shrink-0 font-bold">{materialLabels[i]}</dt>
                      <dd>{MATERIAL_LINKS[key]}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="mt-2 text-xs leading-5 text-slate-600">五臓は東洋医学で体の働きを表す言葉です。色のついた部分が今回のポイントです。</p>
            </div>
          </details>
        )}
      </div>
      {reading?.movement && <button type="button" onClick={onCare}
        className="min-h-11 w-full rounded-2xl bg-[#E9F5F0] px-3 py-2 text-sm font-bold text-[#21634F]">
        この回答に合うケアを見る <span aria-hidden="true">→</span>
      </button>}
    </section>
  );
}
