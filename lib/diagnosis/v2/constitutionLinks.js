import { answerScore } from "./questions.js";
import { MATERIAL_SCORE_LABELS } from "./labels.js";
import { buildFunctionReading } from "./fiveFunctions.js";

// Explain the existing axes with their own inputs. A single clue never
// determines the type. Keep the generic description when evidence is weak.
export function describeType(answers, computed, noticeable) {
  const [direction, reserve] = (computed.core_code || "").split("_batt_");
  const often = key => answerScore(answers[key]) >= 0.5;
  const movement = answers.movement_response;
  let reactionNote, reserveNote;
  if (direction === "brake") {
    if (noticeable.includes("fluid_damp") && often("body_heaviness")) {
      reactionNote = "体や手足が重くなるという回答が、「水分の滞り」とブレーキ傾向の両方に表れています。";
    } else if (movement === "more_tired") {
      reactionNote = "少し動くとさらに疲れることが、活動を抑える方向に傾きやすいと見た理由の一つです。";
    } else if (often("cold_pattern")) {
      reactionNote = "冷えやすく、温めると楽になることも、ブレーキ傾向を見た手がかりです。";
    }
  } else if (direction === "accel") {
    if (noticeable.includes("qi_stagnation") && often("stress_variability")) {
      reactionNote = "緊張で不調の強さが変わるという回答が、「気の滞り」とアクセル傾向の両方に表れています。";
    } else if (movement === "easier") {
      reactionNote = "少し動くと楽になることも、動いて調子をつかみやすいと見た理由の一つです。";
    } else if (often("heat_pattern")) {
      reactionNote = "ほてりやすく、涼しくすると楽になることも、アクセル傾向を見た手がかりです。";
    }
  }
  if (reserve === "small" && noticeable.includes("qi_deficiency") && (often("fatigue_easy") || often("recovery_lag"))) {
    const clue = often("fatigue_easy") ? "普段の活動で疲れやすい" : "翌日まで疲れが残る";
    reserveNote = clue + "ことは、体力が少なめと見た理由の一つ。「気の不足」にも関係します。";
  }
  return { reactionNote, reserveNote };
}

// Only link a traditional interpretation to patterns present in this check.
// The links describe the answers. They never enter scoring or forecast inputs.
export function connectReading(answers, noticeable) {
  const base = buildFunctionReading(answers);
  if (!base) return null;
  const has = key => noticeable.includes(key);
  const often = key => answerScore(answers[key]) >= 0.5;
  const tired = has("qi_deficiency") && (often("fatigue_easy") || often("recovery_lag"));
  const heavy = has("fluid_damp") && often("body_heaviness");
  const tension = has("qi_stagnation") && often("stress_variability");
  const meal = often("postmeal_burden") || answers.recent_symptoms?.includes("digestion_postmeal");
  const links = [];
  let title = base.title;
  let text = base.text;
  let food = base.food;
  if (base.scene === "fatigue.eyes") {
    if (tired) links.push("qi_deficiency");
    if (has("blood_deficiency")) links.push("blood_deficiency");
  } else if (base.names.includes("脾")) {
    if (base.names.includes("肝")) {
      if (tension) links.push("qi_stagnation");
      text = tension
        ? "緊張で調子が変わるのは「気の滞り」を見る手がかり。お腹にも出るという答えから、気の巡りを担う「肝」と、消化を担う「脾」に注目したよ。"
        : "お腹の調子が変わるのは緊張したときなんだね。東洋医学では、緊張と関わる「肝」と、消化を担う「脾」の関係から考えるよ。";
      if (tired && meal) text += "食後の不調と普段の疲れも、食事を力に変える「脾」の働きから見てみよう。";
    } else if (base.scene === "digestive_scene.cold") {
      text = "お腹の冷えが手がかりだね。東洋医学では、食べ物を消化する「脾」の働きと、体の温かさを結びつけて考えるよ。";
      if (tired || heavy) text += tired ? "食事を活動の力に変える働きは「気の不足」とも関係するんだ。" : "水分を運ぶことも「脾」の役目。体の重さと一緒に見てみよう。";
    } else if (tired && heavy && (meal || base.scene === "digestive_scene.meal")) {
      title = "疲れやすさと体の重さのつながり";
      text = "食後の不調と、普段の疲れやすさや体の重さ。東洋医学では、この三つを「脾」の働きから考えるよ。食事から活動の力をつくるのも、水分を全身に運ぶのも、脾の役目なんだ。";
    } else if (tired && base.scene === "digestive_scene.meal") {
      text = "いつもの量を食べたあとの不調と、普段の疲れに注目したよ。東洋医学では、消化から活動の力をつくるまでを「脾」の働きと考えるんだ。";
    }
    if (tired) links.push("qi_deficiency");
    if (heavy || (meal && has("fluid_damp"))) links.push("fluid_damp");
    if (!food.length) food = ["健脾", "補気", "利水"];
  } else if (base.names.includes("肝") && tension) {
    links.push("qi_stagnation");
    text += "緊張と一緒に不調の強さが変わることは「気の滞り」の手がかりにもなるよ。";
    if (!food.length) food = ["理気"];
  } else if (base.names.includes("腎") && often("cold_pattern")) {
    text = "普段の冷えやすさと、温めると楽になる腰の重さが手がかりだね。東洋医学では、足腰と体の温かさに関わる働きを「腎」と呼ぶよ。";
  } else if (base.symptom === "fatigue" && tired) {
    links.push("qi_deficiency");
  }
  const materials = links.slice(0, 2);
  return { ...base, title, text, food, materials, materialLabels: materials.map(key => MATERIAL_SCORE_LABELS[key]) };
}
