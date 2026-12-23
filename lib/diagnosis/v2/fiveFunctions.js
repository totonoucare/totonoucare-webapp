import { selectedSymptomGroups } from "../../condition/symptoms.js";
import { careQuestionFor } from "./careQuestions.js";
import { answerScore } from "./questions.js";

// These are reading guides for the result page, never organ scores or diagnoses.
// No conclusion about a trigger is drawn from two separate frequency answers.
export const FIVE_FUNCTIONS = [
  { name: "肝", role: "緊張・気の巡り", color: "#28745D" },
  { name: "心", role: "思考・眠り", color: "#AC4E50" },
  { name: "脾", role: "消化・栄養", color: "#956014" },
  { name: "肺", role: "呼吸・皮膚", color: "#546B82" },
  { name: "腎", role: "足腰・温かさ", color: "#485694" },
];

function reading(names, title, text, approach, movement, check, food = []) {
  return { names: [...names], title, text, approach, movement, check, food };
}

const SCENES = {
  digestive_scene: {
    tension: reading("肝脾", "緊張すると、お腹にも変化が出る",
      "大事な用事の前に、お腹の調子が気になるんだね。東洋医学では、緊張に関わる「肝」と、食事を受け取る「脾」の関係に注目するよ。",
      "緊張しそうな場面の前に、脇腹に手を当てて呼吸してみましょう。お腹に力が入るタイミングを探る練習です。",
      "line-liver-gb-side-breath", "呼吸の前後で、お腹の力の入り方は変わりましたか？", ["理気", "和胃"]),
    meal: reading("脾", "いつもの量でも気になる食後の調子",
      "お腹が気になるのは、いつも通りに食べたあとなんだね。東洋医学でいう「脾」は、食べ物を消化して、動くための力に変えるところまでを受け持つよ。",
      "いつもの量を食べる日に、一口ごとに箸を置いてみましょう。食後の調子を普段と比べてみてください。",
      "line-spleen-st-shin-stroke", "すねに触れる前後で、お腹の感じは変わりましたか？", ["健脾", "消食"]),
    cold: reading("脾", "お腹の冷えが手がかり",
      "お腹が冷えたときに調子が変わるんだね。東洋医学には、食べ物を消化する「脾」の働きを、体の温かさとの関係から見る考え方があるよ。",
      "お腹を押さずに手の温かさを感じながら、呼吸でどのあたりが動くか確かめましょう。",
      "line-spleen-st-abdominal-breath", "手を当てたところの温かさや力みは変わりましたか？", ["温中", "散寒"]),
  },
  bedtime_scene: {
    thoughts: reading("心", "眠る前も考えごとが続く",
      "布団に入っても頭の中は忙しいんだね。東洋医学では、考えたり、何かに意識を向けたりする働きを「心」と結びつけるよ。",
      "考えごとが浮かんだら、お腹に置いた手の動きを一呼吸ずつ追ってみましょう。",
      "line-spleen-st-abdominal-breath", "考えごとから手の動きに意識を移せましたか？", ["安神"]),
    tension: reading("肝心", "布団の中で気づく体の力み",
      "寝つけない夜は、肩やあごにも力が入るんだね。筋肉の緊張に関わる「肝」と、眠りに関わる「心」。この二つから寝つきを考えてみよう。",
      "寝る支度をしたら、肩甲骨の外側に手を当てます。肩が上がっていないか、奥歯をかみしめていないかに注目しましょう。",
      "line-heart-si-scapula-contact", "肩やあごの力みは、手を当てる前と比べてどうですか？", ["安神", "理気"]),
  },
  mood_scene: {
    thoughts: reading("肝心", "考えごとが頭から離れにくい",
      "気分が沈むと同じことを何度も考えるんだね。東洋医学の「心」が担う思考と、「肝」が担う気の巡りを手がかりに、気持ちを切り替えるきっかけを探ってみよう。",
      "考えが一つのことに集中したとき、左右の脇腹が呼吸と一緒に動く感覚に注目してみましょう。",
      "line-liver-gb-side-breath", "呼吸を追っている間、気持ちに変化はありましたか？", ["理気"]),
    tired: reading("", "動き始めるのがおっくうなとき",
      "気分が沈むと、何かを始めるのにもひと苦労なんだね。そんなとき、座ったまま腕をなでるくらいならどうかな。",
      "動くのがおっくうなときにも試せるように、座って片腕ずつなでる方法を選びました。",
      "line-pc-sj-inner-forearm-stroke", "左右で、手に伝わる感触に違いはありましたか？"),
  },
  shoulder_scene: {
    breath: reading("肝肺", "肩の張りと呼吸の浅さ",
      "緊張したときの肩と息の変化に気づいているんだね。東洋医学では、筋肉の緊張に関わる「肝」と、呼吸を担う「肺」の両方から見ていくよ。",
      "胸に手を置き、息を吸うたびに肩まで持ち上がっていないか確かめましょう。",
      "line-lung-li-chest-breath", "息を吐いたとき、肩の高さや張りはどう変わりましたか？"),
    hands: reading("", "手元の作業で、腕から肩まで張る",
      "手を使うとき、腕と一緒に肩にも力が入っているかも。手首を動かすと肩の感じまで変わるか、試してみよう。",
      "手を使う作業の合間に、手首をゆっくり動かします。肩や肘に力が入り始める手前の大きさで回しましょう。",
      "line-pc-sj-wrist-circle", "手首を回す前後で、首や肩の張りはどうですか？"),
  },
  back_scene: {
    cold: reading("腎", "温めると楽になる腰の重さ",
      "東洋医学では、足腰の力に関わる働きを「腎」と呼ぶよ。君の場合は、腰を温めると楽になるという手がかりがあるね。",
      "腰へ両手を当て、手の温かさが伝わる場所を探してみましょう。",
      "line-kidney-bl-low-back-contact", "腰の重さは、手を当てる前と比べてどうですか？", ["補腎"]),
    sitting: reading("", "長く座ったときの腰の横の縮こまり",
      "座っていると腰の横が縮こまるんだね。体を小さく傾けて、左右の動きやすさを比べてみよう。",
      "座った姿勢のまま、体を左右に小さく傾けます。痛みのない範囲で、脇腹の伸び方に注目しましょう。",
      "line-liver-gb-side-bend", "左右の動きやすさに変化はありましたか？"),
  },
};

export function buildFunctionReading(answers = {}) {
  const symptoms = answers.recent_symptoms;
  if (!Array.isArray(symptoms) || symptoms.includes("none")) return null;
  const question = careQuestionFor(answers);
  const value = question && answers[question.key];
  if (question && value && value !== "unsure") {
    const scene = SCENES[question.key]?.[value];
    const chosen = question.options.find(option => option.value === value);
    if (scene && chosen) {
      return { ...scene, scene: question.key + "." + value, evidence: chosen.label, symptom: selectedSymptomGroups(question.symptoms)[0]?.key };
    }
  }

  const frequent = key => answerScore(answers[key]) >= 0.5;
  const tired = frequent("fatigue_easy") || frequent("recovery_lag");
  const afterMeal = frequent("postmeal_burden") || symptoms.includes("digestion_postmeal");
  const heavy = frequent("body_heaviness");
  if (symptoms.some(key => key.startsWith("fatigue_")) && (heavy || tired)) {
    if (answers.movement_response === "easier" && !symptoms.includes("fatigue_with_activity")) {
      return reading(afterMeal && heavy ? "脾" : "", "少し動くと楽になるのがヒント",
        afterMeal && heavy ? "食後の不調と体の重さが気になるんだね。東洋医学では、食事から力を得ることも、水分を運ぶことも「脾」の働きと考えるよ。"
          : "少し動くと楽になることがあるんだね。動き始めと、少し動いたあとの感覚を比べてみよう。",
        "座ったまま足首を動かし、脚の重さの変化を確かめましょう。",
        "line-kidney-bl-toe-lift", "脚の重さは、足首を動かす前と比べてどうですか？");
    }
    if (answers.movement_response === "more_tired" && !symptoms.includes("fatigue_eases_with_movement")) {
      return reading(afterMeal ? "脾" : "", "少し動くと、さらに疲れる",
        afterMeal ? "食後にも不調が出るんだね。東洋医学では、食事を消化して動く力を生み出すまでを「脾」の働きとして見るよ。"
          : "動くと疲れが増すんだね。まずは横になって、楽に息ができる姿勢を探してみよう。",
        "運動で疲れが増すときに合わせて、横になってお腹の動きを感じる方法を選びました。",
        "line-spleen-st-abdominal-breath", "呼吸のしやすさはどうでしたか？");
    }
  }
  if (frequent("visual_depletion") && frequent("fatigue_easy") && !afterMeal &&
      symptoms.some(key => key.startsWith("fatigue_"))) {
    return { ...reading("肝脾", "目を使ったあとの疲れと、普段の疲れ",
      "東洋医学では、食事から力をつくる「脾」と、目を養う血に関わる「肝」の両方から、疲れの出方を考えるよ。",
      "目を使う作業の区切りに、遠くを眺めながら肩や腕に力が残っていないか確かめましょう。",
      undefined, undefined, ["養血", "補気"]), scene: "fatigue.eyes" };
  }
  if (afterMeal && (tired || heavy)) {
    return reading("脾", heavy ? "食後の調子と体の重さ" : "食後の調子と普段の疲れ",
      heavy ? "食事を消化することと、水分を運ぶこと。東洋医学では、どちらも「脾」の働きと考えるよ。食後の調子と体の重さに共通する手がかりだね。"
        : "東洋医学の「脾」は、食べ物の消化から活動する力を作るところまでを担うよ。食後の不調と疲れを一緒に考えるヒントだね。");
  }
  if (frequent("stress_variability") && frequent("qi_obstruction")) {
    return reading("肝", "緊張と体の張りに注目",
      "張りやつかえが気になるんだね。東洋医学で気の巡りを担う「肝」に注目して、緊張がほどけるときに体のどこが楽になるか観察してみよう。");
  }
  return null;
}
