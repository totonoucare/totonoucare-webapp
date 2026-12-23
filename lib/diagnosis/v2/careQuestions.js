// One optional clarification after the symptom picker. The order is deliberate:
// several symptoms can be checked and the order of taps must not affect the result.
function context(id, key, symptoms, title, options) {
  return {
    id, key, symptoms, title, type: "single", block: "CONTEXT",
    options: [...options, ["unsure", "どれとも言えない・わからない"]]
      .map(([value, label]) => ({ value, label })),
  };
}

export const CARE_QUESTIONS = [
  context("C1", "digestive_scene", ["digestion_bloating", "digestion_loose_stool"],
    "お腹の調子が気になるのは、どんなときが多いですか？", [
      ["tension", "人前に出る前など、緊張したとき"],
      ["meal", "いつも通りの量を食べたあと"],
      ["cold", "お腹が冷えたとき"],
    ]),
  context("C2", "bedtime_scene", ["sleep_onset"],
    "寝つけない夜、布団の中でよく気づくのは？", [
      ["thoughts", "次々に考えごとが浮かぶ"],
      ["tension", "肩やあごに力が入っている"],
    ]),
  context("C3", "mood_scene", ["mood_low"],
    "気分が沈んだとき、どんな感じが近いですか？", [
      ["thoughts", "同じことを何度も考えてしまう"],
      ["tired", "考えたり動き始めたりするのがおっくう"],
    ]),
  context("C4", "shoulder_scene", ["neck_tight", "neck_heavy"],
    "首や肩がつらいとき、一緒に気づくことは？", [
      ["breath", "緊張して呼吸が浅くなる"],
      ["hands", "手元の作業が続いて、腕も張る"],
    ]),
  context("C5", "back_scene", ["back_heavy"],
    "腰が重だるいとき、思い当たることは？", [
      ["cold", "腰が冷えて、温めると楽になる"],
      ["sitting", "座り続けると、腰の横が縮こまる"],
    ]),
];

export function careQuestionFor(answers) {
  const selected = answers?.recent_symptoms;
  if (!Array.isArray(selected) || selected.includes("none")) return null;
  return CARE_QUESTIONS.find(q => q.symptoms.some(key => selected.includes(key))) || null;
}
