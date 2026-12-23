import { FIVE_FUNCTIONS } from "@/lib/diagnosis/v2/fiveFunctions";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";

// Equal radii: a highlighted vertex names a traditional interpretation,
// not an estimate for any organ, including those we did not ask about.
const POSITIONS = [[150, 26], [233, 85], [202, 174], [98, 174], [67, 85]];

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

export default function ConstitutionReading({ reading, onCare }) {
  if (!reading) return null;
  const names = reading.names;
  return (
    <section aria-labelledby="reading-title">
      <h3 id="reading-title" className="text-base font-black text-slate-900">
        {names.length ? "五臓から見る、あなたの体質" : "体の使い方のヒント"}
      </h3>
      {names.length > 0 && (
        <div className="mt-3 rounded-[24px] bg-[#F5FAF7] px-3 py-3.5 ring-1 ring-[#DFEBE3]">
          <p className="mb-1 text-center text-sm font-bold text-[#24564C]">今回の注目は「{names.join("」と「")}」</p>
          <FunctionMap names={names} />
          <p className="px-1.5 text-xs leading-5 text-slate-600">五臓は東洋医学で体の働きを表す言葉です。色のついた部分が今回のポイントです。</p>
        </div>
      )}
      <div className="mt-4 flex items-center gap-2">
        <GuideBotAvatar mood="insight" className="h-10 w-10 shrink-0" />
        <h4 className="text-[15px] font-black leading-6 text-[#24564C]">{reading.title}</h4>
      </div>
      <p className="mt-2 text-sm leading-6 text-[#264D42]">{reading.text}</p>
      {reading.movement && <button type="button" onClick={onCare}
        className="mt-3 min-h-11 w-full rounded-2xl bg-[#E9F5F0] px-3 py-2 text-sm font-bold text-[#21634F]">
        この回答に合うケアを見る <span aria-hidden="true">→</span>
      </button>}
    </section>
  );
}
