// A point, motion and observation form one indivisible practice. The pairings
// are self-observation exercises, not validated treatments or needling advice.
// ST36 location: https://www.toyoiryo.ac.jp/times/amt/itsu-tsubo
// Seated toe raise: https://www.cuh.nhs.uk/patient-information/home-exercise-programme/
// Wrist landmarks: https://www.459.ac.jp/heal/15597/
// Precautions: https://www.va.gov/files/2021-12/4312_AcupressureforSleep.pdf
// LI4 landmark and point-specific precautions: https://www.mskcc.org/cancer-care/patient-education/acupressure-pain-and-headaches
// Index abduction activates the first dorsal interosseous. The movement is a
// way to feel the muscle, not an established headache intervention.
// https://www.siumed.edu/sites/default/files/2021-11/Muscle%20anatomy%20for%20EMG.pdf#page=32
const practices = {
  LI4: {
    name: "合谷", reading: "ごうこく", meridian: "lung_li",
    title: "合谷に触れて、人さし指を開く",
    locate: "手の甲で、人さし指のつけ根から手首に向かって骨をたどります。骨の真ん中あたりの、親指側のくぼみが目印です。",
    steps: ["手のひらを机に置き、親指を少し開きます。", "反対の手の指先を、合谷にそっと置きます。", "人さし指を親指のほうへゆっくり滑らせ、中指の横に戻します。触れているところの筋肉が硬くなったり、ゆるんだりするのを感じてみましょう。"],
    reason: "頭が締めつけられる感じがあるんだね。東洋医学で頭痛のときに使う手のツボが合谷だよ。ここには人さし指を開く筋肉があるから、力を入れたときと抜いたときの違いを指先で確かめられるよ。",
    check: "手を離して、もう一度。指を戻したとき、親指のつけ根の力も抜けるかな？",
    before: "まずは人さし指だけを親指のほうへ少し開いて、戻してみよう。",
    intro: "頭がギュッと締めつけられる今日は、手の甲にある合谷を使うよ。指を戻すときに、手の力がふっと抜けるか試してみてね。",
    precaution: "妊娠中は合谷への刺激を避けてください。",
    patterns: ["qi_stagnation"], movement: true,
  },
  ST36: {
    name: "足三里", reading: "あしさんり", meridian: "spleen_st", organ: "脾",
    title: "足三里に触れて、つま先を上げる",
    locate: "膝のお皿のすぐ下、外側のくぼみから指幅4本分下へ。すねの骨のすぐ外に指を置きます。",
    steps: ["安定した椅子に座り、足裏を床につけます。", "片脚の足三里に軽く触れ、かかとを床につけたまま、つま先を上げて戻します。", "指の下の筋肉が硬くなり、またゆるむ感じを確かめます。"],
    reason: "東洋医学では、食べたものを力に変える働きを「脾」と呼ぶよ。今回は胃経の足三里を目印に、つま先とすねの動きを確かめよう。",
    check: "手を離してもう一度。つま先の上げやすさはどう？",
    before: "まず、かかとを床につけたまま一度つま先を上げてみよう。",
    patterns: ["qi_deficiency", "fluid_damp"], movement: true,
  },
  HT7: {
    name: "神門", reading: "しんもん", meridian: "heart_si", organ: "心",
    title: "神門に指を置いて、肩の力を抜く",
    locate: "手のひらを上に。手首の横じわの小指側で、太いすじのすぐ親指側にあるくぼみです。",
    steps: ["椅子に座り、腕を膝か机に預けます。", "反対の親指を神門にそっと置きます。", "自然に息を吐くたび、肩と指の力をゆるめます。"],
    reason: "東洋医学では眠りと「心」の働きを結びつけて考えるよ。心経の神門にそっと触れて、眠る前に手や肩に入った力に気づく練習をしてみよう。",
    check: "手を離してみて。肩の力は抜きやすくなった？",
    before: "今、肩や指にどれくらい力が入っているかな？",
    patterns: ["blood_deficiency", "fluid_deficiency"],
  },
  PC6: {
    name: "内関", reading: "ないかん", meridian: "pc_sj",
    title: "内関に触れながら、ゆっくり息を吐く",
    locate: "手のひらを上に。手首の横じわから肘へ指幅3本分、前腕の中央で2本のすじの間が目安です。",
    steps: ["楽に座り、前腕を机か膝に預けます。", "反対の親指の腹で内関にそっと触れます。", "息を止めず、手首に力が入らない範囲でゆっくり吐き、自然に吸います。"],
    reason: "緊張が気になるときに東洋医学で使う、心包経の内関を選んだよ。手首を目印にして、吐く息に合わせて手の力が抜けるか試してみよう。",
    check: "手を離した今、息の吐きやすさはどう？",
    before: "一度、いつも通りに息を吐いたときの感覚を覚えておこう。",
    patterns: ["qi_stagnation"],
  },
};

function routine({ code: point, symptom, good: betterDays }, theme) {
  const p = practices[point];
  const count = theme.reserve_small || theme.signal >= 2 ? 3 : 5;
  const intro = betterDays
    ? `この1週間で、同じ悩みのときにこのケアを試して「楽になった」と記録した日が${betterDays}日あったよ。今日はどうかな？`
    : p.intro ? p.intro
    : point === "HT7" ? "今夜は眠る前に、手や肩にどれくらい力が入っているか確かめてみよう。"
    : point === "PC6" ? "気持ちが落ち着かないとき、息を吐くと手の力も抜けるかな？ 一緒に試してみよう。"
    : symptom === "digestion" ? "お腹が気になる日に、すねのツボ？ 実は、東洋医学でいう「胃経」は脚まで通っているんだよ。"
    : "今日は座ったまま、つま先を上げるとすねの筋肉がどう動くか確かめてみよう。";
  const pace = p.movement ? `左右それぞれ${count}回` : `片手で${count}呼吸`;
  const safety = "傷・腫れ・感覚の鈍い場所や血栓がある部位は避けてください。痛みやしびれ、めまいが出たら中止してください。";
  const action = p.steps[0] + p.before + p.steps.slice(1).join("") + pace + "を目安に。";
  const patterns = p.patterns.filter(key => theme.sub_labels?.includes(key));
  return {
    id: "guided-" + point, title: p.title, action, label: action, reason: p.reason,
    meridian_code: p.meridian, line_id: "line-" + p.meridian.replace("_", "-"),
    selection_source: "guided_care", selection_reason: p.reason,
    selection_basis: { symptom, constitution: patterns.length > 0, supporting_patterns: patterns, point_code: point,
      relevance_source: "guided_care", rule_version: "guided_v2" },
    practice: { point, intro, name: p.name, reading: p.reading, locate: p.locate, steps: p.steps,
      check: p.check, before: p.before, pace, betterDays, precaution: p.precaution, organ: p.organ || null },
    care_kind: p.movement ? "movement" : "breath", intensity: "指を置く程度",
    guidance_note: safety, target_date: theme.target_date, timing_label: "今日の一手",
    care_method: { version: "guided_v1", action, kind: p.movement ? "movement" : "breath",
      pressure: "指を置く程度", precaution: (p.precaution || "") + safety, dose: p.movement
        ? { repetitions: count, scope: "per_side" } : { breaths: count, scope: "total" } },
  };
}

export function applyGuidedCare(plan, checkIn, history = []) {
  const theme = plan?.care_theme;
  if (!theme || theme.mode === "tomorrow" || !checkIn || !plan.night_tsubo_set) return plan;
  const symptoms = checkIn.symptoms || [];
  const tension = checkIn.moods?.some(m => ["anxious", "restless", "irritated"].includes(m))
    || symptoms.some(s => ["mood_anxiety", "mood_restless", "mood_irritation"].includes(s));
  const has = key => symptoms.includes(key);
  // Each candidate carries its own reason, even when a different complaint
  // takes priority in the rest of the day's plan.
  const choices = [];
  if (has("headache_tight")) choices.push({ code: "LI4", symptom: "headache" });
  if (symptoms.some(s => s === "sleep" || s.startsWith("sleep_"))) {
    choices.push({ code: "HT7", symptom: "sleep" });
  }
  const digestive = has("digestion_postmeal") || has("digestion_bloating");
  const fatigue = has("fatigue_eases_with_movement") ||
    (has("fatigue_after_rest") && theme.sub_labels?.includes("qi_deficiency"));
  if (digestive || fatigue) {
    const useFatigue = fatigue && (!digestive || theme.symptom_focus === "fatigue");
    choices.push({ code: "ST36", symptom: useFatigue ? "fatigue" : "digestion" });
  }
  if (tension) choices.push({ code: "PC6", symptom: "mood" });
  const set = plan.night_tsubo_set;
  const since = Date.parse(theme.target_date) - 7 * 86400000;
  const recent = (history || []).filter(row => row.checked_at && row.domain === "loosen" &&
    row.source_mode === "today" && row.target_date < theme.target_date && Date.parse(row.target_date) >= since);
  const byId = id => recent.filter(row => row.item_snapshot?.meta?.rule_id === id);
  const worse = id => byId(id).some(row => row.item_snapshot.meta.felt === "worse");
  const blocked = new Set(recent.filter(row => row.item_snapshot?.meta?.felt === "worse")
    .map(row => row.item_snapshot.meta.point_code || row.item_snapshot.meta.rule_id?.replace(/^guided-/, "")).filter(Boolean));
  const candidates = choices.filter(({ code }) => !blocked.has(code)).map(({ code, symptom }) => {
    const good = new Set(byId("guided-" + code).filter(row => row.item_snapshot.meta.felt === "better"
      && row.item_snapshot.meta.selection_basis?.symptom === symptom).map(row => row.target_date)).size;
    const fit = practices[code].patterns.filter(key => theme.sub_labels?.includes(key)).length;
    return { code, symptom, good, primary: symptom === theme.symptom_focus, score: fit + (good ? 3 : 0) };
  }).sort((a, b) => b.score - a.score || Number(b.primary) - Number(a.primary));
  const best = candidates[0];
  const line = best ? routine(best, theme) : set.line_care;
  const points = (set.points || []).filter(point => !blocked.has(point.code) && (!best || point.code !== best.code));
  const skip = line?.id && worse(line.id);
  if (!best && !skip && points.length === set.points?.length) return plan;
  return { ...plan, night_tsubo_set: { ...set, points, line_care: skip ? null : line,
    primary_action: skip ? null : line, continuity_note: "", lead: skip ? "" : line?.reason || "" } };
}
