// Every food link must be present in the ranked recipe's own ingredient
// evidence. Order matters when an ingredient serves several purposes.
const FOOD_AIMS = {
  和胃: "胃の調子を整える", 理気: "気の巡りを助ける", 消食: "消化を助ける",
  健脾: "消化吸収を支える", 補気: "活動に必要な気を補う", 利水: "水分の巡りを助ける",
  温中: "お腹を温める", 散寒: "冷えに備える", 安神: "心を落ち着ける",
  養血: "体を養う血を補う", 補腎: "足腰を支える働きを補う",
};

const MEAL_CONTEXT = {
  "digestive_scene.tension": "緊張に関わる「肝」と消化を担う「脾」。食事ではお腹の調子に注目しました。",
  "digestive_scene.meal": "いつもの量でも食後の調子が気になるので、食べ物を力に変える「脾」に注目しました。",
  "digestive_scene.cold": "お腹が冷えたときの不調を、「脾」の働きと温かさの関係から考えました。",
  "bedtime_scene.thoughts": "寝る前も考えごとが続くときは、思考と眠りに関わる「心」に注目します。",
  "bedtime_scene.tension": "寝つきと肩やあごの力みを「心」と「肝」の関係から見ています。",
  "mood_scene.thoughts": "考えが堂々巡りになるときは、気の巡りに関わる「肝」に注目します。",
  "shoulder_scene.breath": "肩に力が入る場面に合わせて、気の巡りに関わる「肝」に注目しました。",
  "back_scene.cold": "腰の重さを、足腰を支える「腎」の働きから考えました。",
  "fatigue.eyes": "目を使ったあとの疲れと普段の疲れを、「肝」と「脾」の働きから考えました。",
};

export function explainMeal(reading, evidence) {
  if (!reading?.names.length) return null;
  const aims = new Set(reading.food);
  if (reading.names.includes("脾") && reading.scene !== "fatigue.eyes") {
    aims.add("健脾");
    aims.add("補気");
  }
  if (reading.scene === "shoulder_scene.breath") aims.add("理気");
  for (const key of aims) {
    const ingredient = evidence.flatMap(row => row.matched_foods).find(item => item.functions.includes(key));
    if (!ingredient || !FOOD_AIMS[key]) continue;
    let context = MEAL_CONTEXT[reading.scene];
    if (reading.scene === "digestive_scene.tension" && key === "理気") {
      context = "緊張するとお腹の調子が変わることから、気の巡りに関わる「肝」に注目しました。";
    }
    if (reading.scene === "digestive_scene.cold" && (key === "健脾" || key === "補気")) {
      context = "お腹が冷えたときの不調から、消化に関わる「脾」に注目しました。";
    }
    if (!context && reading.names.includes("脾")) {
      context = key === "利水" ? "食後の調子と体の重さから、「脾」が水分を運ぶ働きに注目しました。"
        : "食後の調子を、食べ物から活動の力をつくる「脾」の働きから考えました。";
    }
    if (!context && reading.names.includes("肝")) context = "緊張で張り方が変わることから、気の巡りを担う「肝」に注目しました。";
    if (context) return context + "この料理の" + ingredient.name + "は、食養生で" + FOOD_AIMS[key] + "食材とされています。";
  }
  return null;
}

const MOVEMENT_CONTEXT = {
  "digestive_scene.tension": "緊張とお腹の不調を「肝」と「脾」の関係から見ています。脇腹に手を当てると、息を吐くときにお腹の力が抜けるか確かめられます。",
  "digestive_scene.meal": "食後の不調から、消化を担う「脾」に注目しました。すねの外側は、東洋医学で「脾」と対になる胃の経絡が通るところです。",
  "digestive_scene.cold": "冷えたときのお腹の調子と「脾」の働きに注目しました。手の温かさと呼吸で、お腹に力が入っているところを探ります。",
  "bedtime_scene.thoughts": "眠りに関わる「心」に注目しました。考えごとが続く夜に、意識を一呼吸ごとの手の動きに移す練習です。",
  "bedtime_scene.tension": "筋肉の緊張を「肝」、眠りを「心」から見ています。肩甲骨に手を当てて、寝る前に肩をすくめていないか探ります。",
  "mood_scene.thoughts": "気の巡りを担う「肝」に注目しました。考えごとが続くとき、呼吸で脇腹が動く感覚が気持ちを切り替えるきっかけになります。",
  "mood_scene.tired": "動き出すのがおっくうな日にも、座ったまま片腕ずつ試せる方法です。",
  "shoulder_scene.breath": "張りと呼吸を「肝」と「肺」の関係から見ています。胸に手を置くと、息を吸うときの肩の動きに気づきやすくなります。",
  "shoulder_scene.hands": "作業中に腕も張るという答えから、手首を動かしたときに肩まで力が入るかを確かめます。",
  "back_scene.cold": "足腰の働きに関わる「腎」に注目しました。温めると楽になるという答えから、腰に手の温かさを伝える方法を選びました。",
  "back_scene.sitting": "長く座ると腰の横が縮こまるので、体を傾けたときに伸びにくい側があるか比べます。",
};

export function explainMovement(reading, matchedScene, patterns) {
  if (!reading) return null;
  if (matchedScene && MOVEMENT_CONTEXT[reading.scene]) return MOVEMENT_CONTEXT[reading.scene];
  if (matchedScene && reading.movement === "line-kidney-bl-toe-lift") {
    return (reading.names.includes("脾") ? "「脾」が水分を運ぶ働きに注目しました。" : "") +
      "少し動くと楽になるという答えから、座ったまま脚の重さを比べられる動きを選びました。";
  }
  if (matchedScene && reading.movement === "line-spleen-st-abdominal-breath") {
    return (reading.names.includes("脾") ? "食事から力をつくる「脾」に注目しました。" : "") +
      "動くとさらに疲れるので、横になって手のひらで呼吸を感じる方法を選びました。";
  }
  const common = reading.materials?.find(key => patterns.includes(key));
  if (common === "qi_stagnation" && reading.names.includes("肝")) return "張りやつかえに関わる「気の滞り」を、気の巡りを担う「肝」から見て選んだ動作です。";
  if (common === "fluid_damp" && reading.names.includes("脾")) return "体の重さに関わる「水分の滞り」を、水分を運ぶ「脾」の働きから見て選びました。";
  if (common === "qi_deficiency" && reading.names.includes("脾")) return "普段の疲れに関わる「気の不足」を、食事から力をつくる「脾」の働きから見て選びました。";
  if (common === "blood_deficiency" && reading.names.includes("肝")) return "目の疲れと「血の不足」を、目を養う血に関わる「肝」から見て選びました。";
  return null;
}
