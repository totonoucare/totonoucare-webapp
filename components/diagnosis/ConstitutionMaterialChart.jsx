import { MATERIAL_SCORE_LABELS } from "@/lib/diagnosis/v2/labels";

const CENTER = [180, 143];
const RADIUS = 82;
const LABEL_POSITIONS = [[180, 22], [280, 78], [280, 188], [180, 257], [80, 188], [80, 78]];

function vertex(index, fraction = 1) {
  const angle = (index * Math.PI) / 3 - Math.PI / 2;
  return [
    CENTER[0] + Math.cos(angle) * RADIUS * fraction,
    CENTER[1] + Math.sin(angle) * RADIUS * fraction,
  ];
}

export default function ConstitutionMaterialChart({ scores, highlighted = [] }) {
  const axes = Object.entries(MATERIAL_SCORE_LABELS);
  const values = axes.map(([key]) => scores?.[key]);
  if (values.some(value => !Number.isFinite(value))) return null;

  const points = values.map((value, index) => vertex(index, Math.max(0, Math.min(100, value)) / 100));
  const displayedScores = values.map(Math.round);
  const summary = axes.map(([, label], index) => `${label}${displayedScores[index]}点`).join("、");

  return (
    <div className="mb-5 rounded-[24px] bg-[#F5FAF7] ring-1 ring-[#DFEBE3] px-3 pb-3 pt-1">
      <svg viewBox="0 0 360 292" role="img" aria-label={summary} className="mx-auto block w-full max-w-[360px] font-bold">
        {[0.25, 0.5, 0.75, 1].map(fraction => (
          <polygon key={fraction} points={axes.map((_, index) => vertex(index, fraction).join(",")).join(" ")}
            fill="none"
            stroke="#CFDED7" strokeWidth="1" />
        ))}
        {axes.map(([key], index) => {
          const [x, y] = vertex(index);
          return <line key={key} x1={CENTER[0]} y1={CENTER[1]} x2={x} y2={y} stroke="#CFDED7" />;
        })}
        <polygon points={points.map(point => point.join(",")).join(" ")}
          fill="#69AC98" fillOpacity=".24" stroke="#428D78" strokeWidth="2.5" strokeLinejoin="round" />
        {axes.map(([key, label], index) => {
          const [labelX, labelY] = LABEL_POSITIONS[index];
          const [x, y] = points[index];
          const selected = highlighted.includes(key);
          const color = selected ? "#906019" : "#286C59";
          return (
            <g key={key}>
              <circle cx={x} cy={y} r={selected ? 5 : 3.5} fill={color} stroke="white" strokeWidth="1" />
              <text x={labelX} y={labelY} textAnchor="middle" fontSize="13" fill="#213F35">{label}</text>
              <text x={labelX} y={labelY + 20} textAnchor="middle" fontSize="16" fill={color}>{displayedScores[index]}</text>
            </g>
          );
        })}
      </svg>
      <p className="px-2 text-center text-xs leading-5 text-slate-600">外側に近いほど、その傾向が強いことを示します。</p>
    </div>
  );
}
