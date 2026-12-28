// The marker and the movement cue share the same 216 x 160 coordinate system.
// Each entry contains the view, marker x/y, caption and optional motion path.
const landmarks = {
  LI4:  ["hand", 53, 88, "右手の甲", "M41 46 Q29 44 17 50 M21 42 L16 50 L25 53"],
  SI3:  ["hand", 101, 78, "右手の甲", "M111 38 Q121 39 127 45 M123 36 L128 45 L119 47"],
  ST36: ["shin", 55, 84, "右脚の正面"],
  HT7:  ["palm", 82, 83, "手のひら側"],
  PC6:  ["palm", 70, 121, "手のひら側"],
  PC7:  ["palm", 70, 84, "手のひら側", "M71 46 Q59 42 59 23 M53 30 L59 22 L65 30"],
  PC8:  ["palm", 59, 53, "手のひら側", "M14 33 Q18 21 32 21 M26 15 L33 21 L26 27 M105 26 Q104 15 90 11 M95 5 L89 11 L93 19"],
  LI10: ["arm", 48, 120, "腕の外側"],
  TE5:  ["arm", 66, 92, "手の甲側"],
  LR3:  ["instep", 55, 72, "右足の甲", "M22 40 Q14 27 22 14 M14 19 L22 13 L25 22"],
  SP3:  ["arch", 42, 92, "足の内側"],
  BL57: ["calf", 66, 87, "脚の後ろ側", "M98 144 Q105 133 102 119 M97 127 L102 118 L109 125"],
};

function ArmMotion({ liftWrist }) {
  return (
    <g transform="translate(114 87)" strokeWidth="1.35">
      <rect width="99" height="70" rx="10" fill="#F9F5FA" stroke="none"/>
      {liftWrist ? <>
        {/* At the edge of the desk the entire hand moves with the wrist. */}
        <path d="M5 46 H32 V52" fill="none" stroke="#B9ABBF" strokeWidth="2"/>
        <path d="M6 29 Q17 30 29 30 Q33 30 38 25 L46 15 Q48 13 52 12 L65 5 Q69 3 71 7 L59 23 Q49 35 42 40 Q37 44 30 44 L6 44"/>
        <path d="M49 16 L74 5 Q79 3 80 8 L58 21"/>
        <path d="M54 18 L79 7 Q85 5 85 11 L62 25 L53 29" />
        <path d="M52 24 L61 19 L79 12 C85 10 86 16 82 18 L63 29 L51 35" />
        <path d="M39 37 Q45 31 53 29 L62 26 C67 25 69 30 65 32 L53 39 Q48 43 38 42" />
        <path d="M60 28 L63 27 Q66 27 66 30 L62 32 Z M77 14 L81 13 Q84 13 83 16 L79 18 Z" fill="#FFF8EF" strokeWidth=".8"/>
        <path d="M33 32 Q36 34 36 39 M54 32 L56 35" stroke="#C69683" fill="none"/>
        <path d="M77 43 Q87 36 87 24 M81 30 L87 23 L92 30" stroke="#795488" strokeWidth="2.6" fill="none"/>
      </> : <>
        {/* Oblique view: four digits rest on the desk, the middle finger rises. */}
        <path d="M6 49 H93" stroke="#B9ABBF" strokeWidth="2"/>
        <path d="M6 22 L23 23 Q37 19 48 20 L69 21 Q73 21 73 26 L79 27 Q84 28 83 33 L87 35 Q92 38 87 41 L60 40 Q46 46 28 42 L6 41"/>
        <path d="M48 26 H73 M56 32 L83 33" stroke="#986F62" fill="none"/>
        <path d="M46 27 Q51 26 57 21 L74 7 C79 3 84 8 80 12 L63 27 Q59 30 54 31" fill="#FFE1CC" stroke="#795488" strokeWidth="1.6"/>
        <path d="M29 35 Q38 34 47 40 L57 42 Q62 43 60 47 Q58 49 52 48 L39 46 Q28 44 24 39"/>
        <path d="M74 10 L77 7 Q80 6 80 10 L77 13 Z M81 36 H86 Q89 37 88 39 H81 Z M53 43 L57 44 Q59 44 58 47 L53 46 Z" fill="#FFF8EF" strokeWidth=".8"/>
        <path d="M46 41 L45 44 M64 17 L66 20 M24 27 L23 34" stroke="#C69683" fill="none"/>
        <path d="M89 25 V8 M84 14 L89 7 L94 14" stroke="#795488" strokeWidth="2.6" fill="none"/>
      </>}
      <text x="49.5" y="64" fill="#684778" stroke="none" fontSize="10.5" fontWeight="bold" textAnchor="middle">
        {liftWrist ? "手首を反らす" : "中指を浮かせる"}
      </text>
    </g>
  );
}

function Arm({ elbow }) {
  const y = elbow ? 120 : 92;
  return <>
    <path d="M38 153 Q34 128 42 107 L49 70 Q48 62 39 53 L24 36 Q22 30 28 31 L43 42 L42 14 Q43 8 49 12 L53 33 L54 8 Q57 2 62 8 L64 32 L67 12 Q70 7 75 12 L75 34 L81 22 Q87 17 89 25 L85 53 Q85 64 83 70 L94 126 Q96 138 91 153"/>
    <path d="M45 19 V14 L47 13 L48 19 Z M57 13 V9 L60 9 L61 13 Z M69 18 V14 H72 V18 Z M82 29 L84 24 H86 L85 29 Z" fill="#FFF6ED" strokeWidth="1"/>
    <path d="M50 43 L57 64 M60 41 L64 64 M71 41 L71 64 M80 45 L77 64 M49 70 Q66 72 83 70 M57 78 Q45 114 46 134 M73 78 Q84 109 79 133 M39 143 Q44 138 51 141 M87 141 L93 144" stroke="#C69683" fill="none"/>
    <path d={elbow ? "M28 141 H36 M32 141 V120 M28 120 H36 M30 134 H34 M30 127 H34" : "M33 71 H41 M37 71 V92 M33 92 H41 M35 78 H39 M35 85 H39"} fill="none" stroke="#8B7197"/>
    <path d={`M${elbow ? 32 : 37} ${y} H${elbow ? 48 : 66}`} stroke="#8B7197" strokeDasharray="2 3" fill="none"/>
    <ArmMotion liftWrist={elbow}/>
  </>;
}

function Instep() {
  return <>
    <path d="M44 150 Q47 120 37 86 Q28 64 32 43 L31 21 C31 7 49 7 49 20 L49 34 L52 16 C54 6 67 10 65 20 L63 36 L67 23 C70 14 80 17 79 27 L76 40 L81 32 C86 24 94 30 91 39 L88 48 L94 43 C100 37 108 43 104 51 L99 66 Q95 83 90 99 Q84 116 87 150"/>
    <path d="M35 26 V19 Q40 14 45 19 V26 Z M55 23 L56 17 Q60 14 62 18 L61 24 Z M69 30 L70 24 Q74 22 76 26 L75 31 Z M82 39 L84 34 Q88 32 88 37 L86 41 Z M96 52 L97 47 Q101 45 101 49 L99 53 Z" fill="#FFF6ED" strokeWidth="1"/>
    <path d="M42 43 Q46 69 57 103 M60 43 L62 102 M70 48 L68 101 M81 54 L74 101 M91 62 L79 104 M47 124 Q64 119 85 124" fill="none" stroke="#C69683"/>
  </>;
}

function Arch() {
  return <>
    {/* Show toe abduction from above, separate from the medial landmark. */}
    <g transform="translate(134 115)">
      <path d="M14 37 L10 14 C8 3 21 0 24 11 L27 21 L30 9 C32 0 42 1 41 11 L39 21 L43 12 C46 5 54 9 51 16 L49 24 L54 17 C59 11 65 17 61 22 L58 28 L63 24 C68 20 73 27 68 31 L63 38"/>
      <path d="M14 16 L13 11 Q16 6 20 10 L21 15 Z M33 13 L34 8 Q36 6 38 9 L37 14 Z" fill="#FFF6ED" strokeWidth="1"/>
      <path d="M5 18 Q-3 17 -10 21 M-6 14 L-11 21 L-3 23" fill="none" stroke="#795488" strokeWidth="2.3"/>
    </g>
    <path d="M62 16 Q66 53 41 74 Q34 82 17 90 C4 91 4 105 15 105 L36 105 C56 105 56 93 79 103 C99 112 112 103 108 87 Q99 67 101 16"/>
    <path d="M11 96 Q12 92 19 93 L19 96 Z" fill="#FFF6ED" strokeWidth="1"/>
    <path d="M23 94 Q34 89 42 94 Q55 94 65 87 M74 68 Q84 59 90 69 Q91 76 83 77 M33 85 L33 88 M70 54 Q67 67 55 73" fill="none" stroke="#C69683"/>
  </>;
}

function Calf() {
  return <>
    <path d="M40 6 Q46 27 39 45 C28 78 52 97 51 124 Q45 134 52 143 Q65 152 80 143 Q87 137 81 125 C78 97 101 79 92 47 Q85 26 91 6"/>
    <path d="M45 26 Q65 30 86 26 M48 34 C37 61 52 80 66 87 C78 81 90 58 83 34 M66 40 V87 M60 93 L61 128 M72 93 L71 128 M55 135 Q66 126 77 135" fill="none" stroke="#C69683"/>
  </>;
}

function Landmark({ practice }) {
  const landmark = landmarks[practice.point];
  if (!landmark) return null;
  const [view, x, y, label, arrow] = landmark;
  const labelOffset = view === "arm" ? -26 : 0;
  return (
    <svg viewBox="0 0 216 160" role="img" aria-label={practice.name + "の位置の目安。" + practice.locate}
      className="mx-auto block w-full max-w-[252px]">
      <g fill="#FCE4D5" stroke="#986F62" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {view === "arm" && <Arm elbow={practice.point === "LI10"} />}
        {view === "instep" && <Instep />}
        {view === "arch" && <Arch />}
        {view === "calf" && <Calf />}
        {view === "hand" && <>
          <path d="M57 151 L56 129 Q51 115 37 101 L13 75 C8 68 15 61 22 66 L43 81 Q49 84 48 72 L46 21 C46 12 57 12 58 21 L61 58 L62 11 C62 2 74 2 74 11 L75 58 L78 18 C79 10 90 11 90 20 L89 64 L95 37 C97 30 107 32 106 40 L101 95 Q100 111 93 129 L95 151"/>
          <path d="M49 26 V21 Q52 17 55 21 L56 26 Z M65 16 V11 Q68 7 71 11 V16 Z M80 24 L81 19 Q84 15 87 19 L86 24 Z M97 43 L98 39 Q101 35 103 39 L102 44 Z" fill="#FFF6ED" strokeWidth="1"/>
          <path d="M55 66 L65 113 M70 66 L75 113 M84 69 L83 113 M96 77 L90 112 M24 79 L28 75" fill="none" stroke="#C69683"/>
        </>}
        {view === "shin" && <>
          <path d="M47 5 C48 26 36 31 41 53 C37 83 46 98 53 149 L83 149 Q87 112 95 86 C99 59 89 57 93 38 L90 5" />
          <path d="M49 33 Q65 25 82 34 C86 45 78 57 66 57 C54 57 47 46 49 33Z" fill="#FFF3E8"/>
          <path d="M64 63 Q69 96 68 141 M57 64 Q54 63 51 60" fill="none" stroke="#BD927E" />
          <path d="M33 55 V84 M29 55 H37 M29 84 H37" stroke="#8B7197" fill="none"/>
          {[59,66,73,80].map(v => <path d={`M30 ${v} h6`} key={v} stroke="#B7A6C2" />)}
        </>}
        {view === "palm" && <>
          <path d="M49 151 L50 86 Q49 76 31 56 L21 39 Q20 33 27 34 L44 48 L40 15 Q41 7 48 12 L54 36 L54 8 Q58 0 63 8 L66 35 L69 11 Q74 5 78 12 L78 38 L86 21 Q91 17 94 24 L95 56 Q96 69 91 83 L95 151"/>
          <path d="M51 83 Q70 86 91 83 M46 50 Q59 58 54 71 M64 90 L61 144 M76 90 L79 144 M86 81 L89 140" fill="none" stroke="#C69683"/>
          {practice.point === "PC6" && <path d="M41 84 V121 M37 84 H45 M37 121 H45 M39 96 H43 M39 109 H43" stroke="#8B7197" fill="none" />}
        </>}
        {arrow && <path d={arrow} fill="none" strokeWidth="2.6" stroke="#795488"/>}
      </g>
      <path d={`M${x} ${y} H110 L129 ${87 + labelOffset} H201`} stroke="#855591" fill="none" strokeWidth="1.5"/>
      <circle cx={x} cy={y} r="10" fill="#9854AB" opacity=".2"/>
      <circle cx={x} cy={y} r="5.5" fill="#895298" stroke="white" strokeWidth="2"/>
      <g textAnchor="middle" fill="#684778" transform={labelOffset ? `translate(0 ${labelOffset})` : undefined}>
        <text x="166" y="59" fontSize="12">{practice.reading}</text>
        <text x="166" y="79" fontSize="18" fontWeight="bold">{practice.name}</text>
        <text x="166" y="107" fontSize="12">{label}</text>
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
