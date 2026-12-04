import { answerScore } from "./questions.js";

export function symptomCorroboration(answers) {
  const selected = new Set(Array.isArray(answers?.recent_symptoms) ? answers.recent_symptoms : []);
  const recurring = key => answerScore(answers?.[key]) >= 0.5;
  return {
    qi_deficiency: selected.has("digestion_loose_stool") && recurring("fatigue_easy") && recurring("postmeal_burden"),
    qi_stagnation: selected.has("mood_irritation") && selected.has("neck_tight") && recurring("stress_variability"),
    blood_stasis: (selected.has("neck_stabbing") || selected.has("back_stabbing")) && recurring("fixed_discomfort"),
    fluid_deficiency: (selected.has("sleep_waking") || selected.has("sleep_light")) && recurring("general_dryness")
      && answers?.fluid_deficiency_clues?.includes("evening_heat"),
    fluid_damp: (selected.has("swelling_morning") || selected.has("swelling_evening")) && recurring("body_heaviness"),
  };
}

export function buildResultFinding(answers, computed) {
  const selected = new Set(Array.isArray(answers?.recent_symptoms) ? answers.recent_symptoms : []);
  const recurring = key => answerScore(answers?.[key]) >= 0.5;
  const materials = computed?.material_scores || {};

  if (materials.fluid_damp >= 35 && materials.fluid_deficiency >= 35
      && recurring("general_dryness") && (selected.has("swelling_evening") || selected.has("swelling_morning"))) {
    const swelling = selected.has("swelling_evening") ? "夕方に脚がむくむ" : "朝に顔や手がむくむ";
    return {
      title: "むくみと乾きが同時に出る理由",
      evidence: `「${swelling}」と「目・口・肌などの乾きが続く」`,
      body: "東洋医学では、水分をさばく働きと、必要なところに潤いを届ける働きを分けて見ます。この回答の組み合わせでは、余分な水分がたまりやすい「湿」と、表面に潤いが行き渡りにくい「津液不足」の両方が見立てに入ります。",
    };
  }
  if (materials.qi_deficiency >= 35 && selected.has("digestion_postmeal") && recurring("fatigue_easy")) {
    const loose = selected.has("digestion_loose_stool");
    return {
      title: loose ? "胃もたれ・軟便・疲れをひとつながりで見る" : "食後の胃もたれと、動くときの疲れのつながり",
      evidence: loose ? "「食後に胃がもたれる」「便がゆるい」「動くと疲れやすい」" : "「食後に胃がもたれる」と「動くと疲れやすい」",
      body: "東洋医学の「脾」は、飲食物を消化して、動くための気に変える働きまでを指します。食後の胃の重さと活動時の疲れがそろうと、食事を受け取る段階から余力が落ちやすい、という見立てになります。",
    };
  }
  if (materials.blood_stasis >= 35 && recurring("fixed_discomfort") && (selected.has("neck_stabbing") || selected.has("back_stabbing"))) {
    const site = selected.has("neck_stabbing") && selected.has("back_stabbing") ? "首・肩や腰" : selected.has("neck_stabbing") ? "首・肩" : "腰";
    return {
      title: `${site}に繰り返し現れる刺すような痛み`,
      evidence: "「刺すように痛い」と「同じ場所に残りやすい」",
      body: "東洋医学では、同じ場所に繰り返し出る、位置がはっきりした刺すような痛みを「瘀血」を見分ける手がかりにします。痛みの場所と質がそろうことが、今回の見立てのポイントです。",
    };
  }
  if (materials.qi_stagnation >= 35 && selected.has("neck_tight") && recurring("stress_variability")) {
    return {
      title: "緊張の変化が首・肩のつっぱりに出やすい",
      evidence: "「首・肩が張ってつっぱる」と「緊張や気分で張り方が変わる」",
      body: "気分の変化と一緒に張り方が動くことは、東洋医学で「気滞」を見る手がかりです。今回の回答では、負担が現れる場所として首・肩が具体的に見えてきます。",
    };
  }
  if (materials.fluid_deficiency >= 35 && selected.has("sleep_waking") && recurring("general_dryness")
      && answers?.fluid_deficiency_clues?.includes("evening_heat")) {
    return {
      title: "夕方からのほてりと、途中で目が覚めること",
      evidence: "「途中で目が覚める」「乾きが続く」「夕方から夜にほてる」",
      body: "東洋医学では、体を潤し、熱を抑える働きを「陰液」として捉えます。乾きと夕方以降のほてりがそろうと、睡眠の悩みも、夜に熱が落ち着きにくいという見立てでつながります。",
    };
  }
  if (recurring("body_heaviness") && (selected.has("fatigue_eases_with_movement") || answers?.movement_response === "easier")) {
    return {
      title: "動きはじめると軽くなる重だるさ",
      evidence: "「体や手足が重い」と「少し動くと楽になる」",
      body: "東洋医学では、動いたときに重さがどう変わるかを手がかりにします。この組み合わせでは、動く力をどれだけ持っているかに加え、気や水分が滞って動き出しにくい傾向にも目を向けます。",
    };
  }
  if (recurring("fatigue_easy") && recurring("recovery_lag")) {
    return {
      title: "疲れが出る早さと、回復にかかる時間",
      evidence: "「普段どおりに動いても疲れやすい」と「休んでも翌日まで残りやすい」",
      body: "東洋医学の「気虚」は、活動を続ける力と、休んだあとに力を取り戻す働きの両方から見ます。この回答では、動き始めてからの疲れと、翌朝まで持ち越す疲れが一緒に出ています。",
    };
  }
  return null;
}
