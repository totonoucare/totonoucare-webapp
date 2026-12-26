import { SubIllust } from "@/components/illust/sub";
import InsightPanel from "@/components/mimoru/InsightPanel";
import { FIVE_FUNCTIONS } from "@/lib/diagnosis/v2/fiveFunctions";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";

// Equal radii: a highlighted vertex names a traditional interpretation,
// not an estimate for any organ, including those we did not ask about.
const POSITIONS = [[150, 26], [233, 85], [202, 174], [98, 174], [67, 85]];

const MATERIAL_LINKS = {
  qi_deficiency: ["脾", "食事から力をつくる"],
  fluid_damp: ["脾", "水分を全身に運ぶ"],
  qi_stagnation: ["肝", "気の巡りを整える"],
  blood_deficiency: ["肝", "血を蓄え、目を養う"],
};

function FunctionMap({ names }) {
  return (
    <svg viewBox="6 0 288 222" className="mx-auto block w-full max-w-[260px] font-bold"
      role="img" aria-label={FIVE_FUNCTIONS.map(({ name, role }) =>
        (names.includes(name) ? "今回の注目項目 " : "") + name + "、" + role).join("。")}>
      <polygon points={POSITIONS.map(point => point.join(",")).join(" ")}
        fill="#E7F2EC" stroke="#BDD9CB" strokeWidth="2" />
      {names.length === 2 && <polyline
        points={names.map(name => POSITIONS[FIVE_FUNCTIONS.findIndex(item => item.name === name)].join(",")).join(" ")}
        stroke="#508875" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="4 6" fill="none" />}
      {FIVE_FUNCTIONS.map(({ name, role, color }, index) => {
        const [x, y] = POSITIONS[index];
        const active = names.includes(name);
        return (
          <g key={name} transform={`translate(${x} ${y})`} textAnchor="middle">
            {active && <circle r="24" stroke={color} fill="white" strokeWidth="1.5" />}
            <circle r={active ? 21 : 18} fill={active ? color : "white"} stroke={active ? color : "#C9DBD4"} />
            <text y="6" fontSize="18" fill={active ? "white" : "#50675F"}>{name}</text>
            <text y="41" fontSize="15" stroke="#F5FAF7" strokeWidth="4" paintOrder="stroke"
              fill={active ? color : "#516760"}>{role}</text>
          </g>
        );
      })}
    </svg>
  );
}

function ReadingFigure({ reading }) {
  const { names = [], materials = [], materialLabels = [] } = reading;
  const links = materials.flatMap((key, i) => {
    const [name, role] = MATERIAL_LINKS[key] || [];
    return names.includes(name) && materialLabels[i] ? [{ key, name, role, label: materialLabels[i] }] : [];
  });
  return (
    <figure className="my-4">
      <FunctionMap names={names} />
      {links.length > 0 && (
        <dl className="mt-3 divide-y divide-[#DFEBE4] rounded-2xl bg-white/90 px-3 ring-1 ring-[#DDEBE3]">
          {links.map(({ key, name, role, label }) => (
            <div key={key} className="grid grid-cols-[auto_1fr] items-center gap-x-2 py-2.5">
              <dt className="contents">
                <SubIllust code={key} title={label} aria-hidden="true" className="row-span-2" />
                <span className="text-sm font-bold leading-5">{label}</span>
              </dt>
              <dd className="mt-0.5 text-xs leading-5 text-[#415E55]">
                <strong style={{ color: FIVE_FUNCTIONS.find(item => item.name === name).color }}>{name}</strong>が{role}働き
              </dd>
            </div>
          ))}
        </dl>
      )}
      <figcaption className="mt-2 text-center text-xs leading-5 text-[#536D63]">
        五臓は体の働きを表す東洋医学の言葉
      </figcaption>
    </figure>
  );
}

function IllustratedReading({ reading, data }) {
  const parts = data.illustration;
  // Older, already generated overviews are still readable as plain text.
  return (
    <div className="text-pretty leading-7">
      {parts ? (
        <>
          <p>{parts.opening}</p>
          <p className="mt-2">{parts.bridge}</p>
        </>
      ) : <p className="whitespace-pre-line">{data.overview}</p>}
      <ReadingFigure reading={reading} />
      {parts && <p>{parts.closing}</p>}
    </div>
  );
}

export default function ConstitutionReading({ reading, finding, insight, context, onCare }) {
  if (!reading && !finding && !insight?.available) return null;
  const showFigure = Boolean(reading?.names?.length);
  const pending = insight?.available && insight.loading && !insight.data;
  const title = (showFigure && insight?.data?.illustration?.headline) || reading?.title
    || (insight?.available ? "ミモルの見立て" : finding?.title);
  const fallback = reading?.text || finding?.body;
  return (
    <section aria-labelledby="reading-title" className="space-y-4">
      <div className="rounded-[22px] bg-[#F4F9F6] p-4 ring-1 ring-[#DBEAE1]">
        <div className="flex items-center gap-2.5">
          <GuideBotAvatar mood={pending ? "thinking" : "insight"} className="h-10 w-10 shrink-0" />
          <h3 id="reading-title" className="text-balance text-base font-black leading-6 text-[#1B473F]">{title}</h3>
        </div>
        <div className="mt-3 text-sm leading-6 text-[#264D42]">
          {insight?.available ? (
            <InsightPanel insight={insight} context={context} embedded
              fallback={pending ? null : fallback}
              renderOverview={showFigure ? data => <IllustratedReading reading={reading} data={data} /> : null} />
          ) : <p>{fallback}</p>}
          {showFigure && !insight?.data && <ReadingFigure reading={reading} />}
        </div>
      </div>
      {reading && onCare && <button type="button" onClick={onCare}
        className="min-h-11 w-full rounded-2xl bg-[#E9F5F0] px-3 py-2 text-sm font-bold text-[#21634F]">
        この回答に合うケアを見る <span aria-hidden="true">→</span>
      </button>}
    </section>
  );
}
