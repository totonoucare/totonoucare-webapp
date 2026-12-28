// Schematic landmarks on the front of the leg, back of the hand or inner wrist.
function Landmark({ practice }) {
  const leg = practice.point === "ST36";
  const hand = practice.point === "LI4";
  const [x, y] = hand ? [53, 88] : leg ? [55, 84] : practice.point === "HT7" ? [82, 83] : [70, 121];
  return (
    <svg viewBox="0 0 216 160" role="img" aria-label={practice.name + "の位置の目安。" + practice.locate}
      className="mx-auto block w-full max-w-[252px]">
      <g fill="#FCE4D5" stroke="#986F62" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {hand ? <>
          <path d="M57 151 L56 129 Q51 115 37 101 L13 75 C8 68 15 61 22 66 L43 81 Q49 84 48 72 L46 21 C46 12 57 12 58 21 L61 58 L62 11 C62 2 74 2 74 11 L75 58 L78 18 C79 10 90 11 90 20 L89 64 L95 37 C97 30 107 32 106 40 L101 95 Q100 111 93 129 L95 151"/>
          <path d="M49 26 V21 Q52 17 55 21 L56 26 Z M65 16 V11 Q68 7 71 11 V16 Z M80 24 L81 19 Q84 15 87 19 L86 24 Z M97 43 L98 39 Q101 35 103 39 L102 44 Z" fill="#FFF6ED" strokeWidth="1"/>
          <path d="M55 66 L65 113 M70 66 L75 113 M84 69 L83 113 M96 77 L90 112 M24 79 L28 75" fill="none" stroke="#C69683"/>
          <path d="M41 46 Q29 44 17 50 M21 42 L16 50 L25 53" fill="none" strokeWidth="2.8" stroke="#795488"/>
        </> : leg ? <>
          <path d="M47 5 C48 26 36 31 41 53 C37 83 46 98 53 149 L83 149 Q87 112 95 86 C99 59 89 57 93 38 L90 5" />
          <path d="M49 33 Q65 25 82 34 C86 45 78 57 66 57 C54 57 47 46 49 33Z" fill="#FFF3E8"/>
          <path d="M64 63 Q69 96 68 141 M57 64 Q54 63 51 60" fill="none" stroke="#BD927E" />
          <path d="M33 55 V84 M29 55 H37 M29 84 H37" stroke="#8B7197" fill="none"/>
          {[59,66,73,80].map(v => <path d={`M30 ${v} h6`} key={v} stroke="#B7A6C2" />)}
        </> : <>
          <path d="M49 151 L50 86 Q49 76 31 56 L21 39 Q20 33 27 34 L44 48 L40 15 Q41 7 48 12 L54 36 L54 8 Q58 0 63 8 L66 35 L69 11 Q74 5 78 12 L78 38 L86 21 Q91 17 94 24 L95 56 Q96 69 91 83 L95 151"/>
          <path d="M51 83 Q70 86 91 83 M46 50 Q59 58 54 71 M64 90 L61 144 M76 90 L79 144 M86 81 L89 140" fill="none" stroke="#C69683"/>
          {practice.point === "PC6" && <path d="M41 84 V121 M37 84 H45 M37 121 H45 M39 96 H43 M39 109 H43" stroke="#8B7197" fill="none" />}
        </>}
      </g>
      <path d={`M${x} ${y} H110 L129 87 H201`} stroke="#855591" fill="none" strokeWidth="1.5"/>
      <circle cx={x} cy={y} r="10" fill="#9854AB" opacity=".2"/>
      <circle cx={x} cy={y} r="5.5" fill="#895298" stroke="white" strokeWidth="2"/>
      <g textAnchor="middle" fill="#684778">
        <text x="166" y="59" fontSize="12">{practice.reading}</text>
        <text x="166" y="79" fontSize="18" fontWeight="bold">{practice.name}</text>
        <text x="166" y="107" fontSize="12">{leg ? "右脚の正面" : hand ? "右手の甲" : "手のひら側"}</text>
      </g>
    </svg>
  );
}

export function GuidedPractice({ line }) {
  const p = line.practice;
  return (
    <div className="mt-3 space-y-3 text-sm leading-6 text-[#493E52]" data-guided-practice={p.point}>
      <p className="font-bold text-[#704881]">{p.pace}　・　触れる程度</p>
      {p.precaution && <p className="text-xs leading-5">{p.precaution}</p>}
      <div className="rounded-2xl bg-white px-3 pb-3 pt-1">
        <Landmark practice={p} />
        <p className="text-[13px] leading-5">{p.locate}</p>
      </div>
      <ol className="space-y-2">
        {p.steps.map((step, i) => <li key={step} className="flex items-start gap-2">
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#795488] text-xs font-bold text-white">{i + 1}</span>
          <span>{step}{i === 0 && <span className="block font-bold">{p.before}</span>}</span>
        </li>)}
      </ol>
      <p className="rounded-xl bg-white/85 px-3 py-2 font-bold text-[#684778]">{p.check}</p>
    </div>
  );
}

export function PracticeFeedback({ row, busy, onChange }) {
  const felt = row?.item_snapshot?.meta?.felt;
  if (!row?.id) return null;
  return (
    <fieldset className="mt-4 min-w-0 border-t border-[#DBCFE3] pt-2" disabled={busy}>
      <legend className="pr-2 text-[13px] font-bold text-[#674877]">試したあとの感じは？（任意）</legend>
      <div className="flex flex-wrap gap-1.5">
        {[["better", "楽になった"], ["same", "変わらない"], ["worse", "つらくなった"]].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={felt === key}
            onClick={() => onChange(row, felt === key ? null : key)}
            className="min-h-11 flex-auto whitespace-nowrap rounded-xl bg-white px-2 text-xs font-bold text-[#674877] ring-1 ring-[#E2D6E7] aria-pressed:bg-[#714880] aria-pressed:text-white">
            {label}
          </button>
        ))}
      </div>
      {felt && <p role="status" className="mt-2 text-xs leading-5 text-[#604569]">
        {felt === "worse" ? "今日はここで中止しよう。つらさが続くときは医療機関に相談してね。" : "体感を記録したよ。もう一度押すと取り消せるよ。"}
      </p>}
    </fieldset>
  );
}
