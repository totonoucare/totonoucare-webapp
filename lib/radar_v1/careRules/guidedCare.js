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
  // Surface landmarks: https://mr.meiji-u.ac.jp/mr_keiketsu/keiketsu/
  // LI10, TE05, SI03, PC07, PC08, SP03, LR03, BL57 (-a.html).
  // Each movement is an observation cue, separate from traditional point selection.
  LI10: {
    name: "手三里", reading: "てさんり", meridian: "lung_li",
    title: "手三里に触れて、手首を反らす",
    locate: "肘を曲げ、肘のしわの外端から手首へ指幅3本分。前腕の親指側で、手首を反らすと盛り上がるところが目印です。",
    intro: "手首をちょっと反らすと、肘の近くまで動くのがわかるかな？ 肩を楽にして試してみよう。",
    steps: ["手の甲を上にして前腕を机に置き、手首から先を机の端から出します。", "反対の手の指を手三里に置き、肘は机に預けます。", "指を楽に伸ばし、手の甲を少し持ち上げて戻します。指の下の筋肉がゆるむところまで待ちます。"],
    before: "一度、手首を反らしてみよう。肩も一緒に上がるかな？",
    check: "手を離してもう一度。肩を下ろしたまま手首を反らせるかな？",
    reason: "東洋医学では、手三里のある大腸経は腕から肩へ続くと考えるよ。手首を反らす筋肉に触れると、腕に力が入る瞬間がわかるんだ。肩まで力んでいないか、そのタイミングで確かめよう。",
    patterns: ["qi_stagnation", "blood_stasis"], movement: true,
  },
  TE5: {
    name: "外関", reading: "がいかん", meridian: "pc_sj",
    title: "外関に触れて、中指を浮かせる",
    locate: "手の甲側で、手首のしわから肘へ指幅3本分。前腕の左右の骨の間、ほぼ中央です。",
    intro: "中指をほんの少し浮かせてみて。指の動きが腕のどこまで伝わるか、探ってみよう。",
    steps: ["前腕と手のひらを机に置き、指を楽に開きます。", "反対の指の腹を外関にそっと当てます。", "手首を机に置いたまま、中指を少し浮かせて下ろします。ほかの指も一緒に動いて大丈夫です。"],
    before: "中指を一度浮かせてみよう。手首にも力が入るかな？",
    check: "指を離してもう一度。中指を下ろしたとき、手首の力はどう？",
    reason: "外関は、東洋医学で腕から肩を通って耳の周りへ続くとされる三焦経のツボだよ。中指を伸ばすと前腕の筋肉も動くから、指を下ろした瞬間に腕の力が抜けるか感じてみよう。",
    patterns: ["fluid_damp"], movement: true,
  },
  SI3: {
    name: "後渓", reading: "こうけい", meridian: "heart_si",
    title: "後渓に触れて、小指を開く",
    locate: "手を軽く握ったとき、小指のつけ根にできる横じわの端。手のひらと手の甲の境目で、骨の出っ張りのすぐ手首側です。",
    intro: "今日は小指をすっと開いてみよう。手の外側にそっと触れると、力が入る瞬間がわかるよ。",
    steps: ["手のひらを机に置き、指を自然にそろえます。", "反対の手の指を後渓に添えます。小指の通り道を空けておきます。", "小指を机の上で外へ滑らせ、ゆっくり薬指の横に戻します。手の外側の張りを感じてみましょう。"],
    before: "一度、小指を開いて戻してみて。手首も一緒に動くかな？",
    check: "手を離してもう一度。手首を置いたまま、小指をどこまで開けるかな？",
    reason: "東洋医学では、背中の中央を通る「督脈」と関わる手のツボが後渓だよ。背すじを動かさずに試せるよう、小指を開く筋肉の張りとゆるみを手元で確かめる動きにしたよ。",
    patterns: ["blood_stasis"], movement: true,
  },
  PC7: {
    name: "大陵", reading: "だいりょう", meridian: "pc_sj",
    title: "大陵に触れて、指をほどく",
    locate: "手のひら側で、手首を曲げたときにできる横じわのほぼ中央。すじが2本見えるときは、その間です。",
    intro: "寝る前に、手にどのくらい力が入ってるか試してみよう。指をゆるめるときの手首がポイントだよ。",
    steps: ["手のひらを上にし、前腕を膝か机に預けます。", "反対の指の腹を大陵にそっと置きます。手首はまっすぐに保ちます。", "指先を手のひらへ軽く曲げ、息を吐きながらゆっくりほどきます。指は自然に丸みが残るところで止めます。"],
    before: "指を軽く曲げて開いてみて。手首まで曲がっていないかな？",
    check: "手を離してもう一度。指をほどくとき、手首は楽にしていられるかな？",
    reason: "東洋医学では心包経を気持ちの落ち着きと結びつけて考えるよ。その代表的なツボ（原穴）が大陵なんだ。寝る前に指をゆるめるとき、手首まで力んでいないか気づきやすい場所なんだ。",
    patterns: ["blood_deficiency"], movement: true,
  },
  PC8: {
    name: "労宮", reading: "ろうきゅう", meridian: "pc_sj",
    title: "労宮に触れて、親指と小指を合わせる",
    locate: "手を軽く握って、中指の先が手のひらに触れるあたり。人さし指と中指につながる骨の間が目安です。",
    intro: "親指と小指の先を、そっと合わせてみよう。指先が触れる瞬間、手のひらの形はどう変わるかな？",
    steps: ["肘を机に置き、手のひらを自分に向けます。", "反対の人さし指を親指側から労宮にそっと当てます。", "親指と小指の先をゆっくり近づけ、力を抜いて戻します。指先が届く手前で止めても大丈夫です。"],
    before: "まず一度、親指と小指を近づけてみよう。ほかの指にも力が入るかな？",
    check: "手を離してもう一度。残りの3本の指はどんな感じ？",
    reason: "労宮は、東洋医学で気持ちが落ち着かないときに使う手のひらのツボだよ。親指と小指を近づけると手のひらがくぼむから、力を抜くと形が戻る様子も指先で追えるよ。",
    patterns: ["qi_stagnation"], movement: true,
  },
  SP3: {
    name: "太白", reading: "たいはく", meridian: "spleen_st", organ: "脾",
    title: "太白に触れて、足の親指を開く",
    locate: "足の内側で、親指のつけ根の大きな出っ張りから、かかと側へ少し戻ったくぼみ。足の甲と足裏の境目です。",
    intro: "お腹のことと足の親指に、どんな関係があるのかな？ 東洋医学で「脾」とつながる足のツボを探してみよう。",
    steps: ["座って片足を反対の太ももに乗せます。無理なく足の内側に手が届く姿勢で行います。", "親指のつけ根のすぐ後ろにある太白に、指先を添えます。", "足の親指を隣の指から少し離すつもりで動かし、ゆるめます。指の間が開かなくても、つけ根の感触を確かめてみましょう。"],
    before: "まず足の親指を開いてみて。足裏はぎゅっと縮むかな？",
    check: "手を離してもう一度。親指を開くとき、足裏の力の入り方はどう？",
    reason: "東洋医学では、消化に関わる「脾」と足の親指を結ぶ道すじを脾経と呼ぶよ。太白はその代表的なツボ（原穴）なんだ。親指を開くときに働く筋肉がここを通るから、足裏に入る力を指先で確かめてみよう。",
    patterns: ["fluid_damp"], movement: true,
  },
  LR3: {
    name: "太衝", reading: "たいしょう", meridian: "liver_gb", organ: "肝",
    title: "太衝に触れて、足の親指を上げる",
    locate: "足の甲で、親指と隣の指の間から足首へ向かって指を滑らせます。2本の骨が近づく手前のくぼみです。",
    intro: "イライラが気になる今日は、足の指に注目。親指を上げたとき、ほかの指はどうしてるかな？",
    steps: ["座って片足を手の届く位置に置き、かかとを支えます。", "足の甲の太衝に指の腹をそっと置きます。", "足の親指を甲のほうへ少し上げ、ゆっくり戻します。ほかの指は自然に動かしてかまいません。"],
    before: "一度、足の親指を上げてみよう。隣の指は丸まるかな？",
    check: "手を離してもう一度。親指を上げるとき、隣の指に入る力はどう？",
    reason: "東洋医学ではイライラと「肝」の働きを結びつけて考えるよ。肝経を代表するツボ（原穴）の太衝は、足の親指と隣の指の骨の間にあるんだ。ここを目印に、親指を動かすときのほかの指の力みに気づけるか試してみよう。",
    patterns: ["qi_stagnation"], movement: true,
  },
  BL57: {
    name: "承山", reading: "しょうざん", meridian: "kidney_bl",
    title: "承山に触れて、かかとを上げる",
    locate: "ふくらはぎの後ろ側。かかとを少し上げたとき、筋肉のふくらみが下に向かって細くなる境目の中央です。",
    intro: "かかとを下ろしたとき、ふくらはぎがどんなふうにゆるむか、座ったまま確かめてみよう。",
    steps: ["安定した椅子に座り、両足を床につけます。背中が楽なまま手が届く範囲で行います。", "片脚の承山に指を添えます。ふくらはぎはつかまず、指先で軽く触れます。", "足の指のつけ根を床に残し、かかとを少し浮かせてゆっくり下ろします。ふくらはぎの硬さが変わるのを感じてみましょう。"],
    before: "一度かかとを上げて戻してみよう。下ろすときはなめらかかな？",
    check: "手を離してもう一度。かかとが床に着く直前の動きはどう？",
    reason: "東洋医学で背中から脚の後ろへ続くとされる膀胱経に、承山があるよ。かかとを上げ下げするとふくらはぎが働くから、下ろすときに力が抜ける様子を指先で感じてみよう。",
    precaution: "片脚だけ急に腫れたり痛んだりしたときは、ケアを控えて早めに受診してください。",
    patterns: ["fluid_damp"], movement: true,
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
      relevance_source: "guided_care", rule_version: "guided_v3" },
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
  const has = key => symptoms.includes(key);
  const mood = (answer, daily) => has("mood_" + answer) || checkIn.moods?.includes(daily);
  // A list is ordered by the specific answer. Preserve alternatives for
  // every reported concern, including those outside the primary focus.
  const choices = [];
  function offer(symptom, ...codes) {
    for (const [rank, code] of codes.entries()) {
      const prior = choices.find(c => c.symptom === symptom && c.code === code);
      if (prior) prior.rank = Math.min(prior.rank, rank);
      else choices.push({ symptom, code, rank });
    }
  }
  if (has("headache_tight")) offer("headache", "LI4", "TE5");
  if (has("headache_heavy")) offer("headache", "TE5");
  if (has("neck_tight")) offer("neck_shoulder", "LI10", "SI3", "TE5");
  if (has("neck_heavy")) offer("neck_shoulder", "TE5", "LI10", "SI3");
  if (has("back_tight")) offer("low_back_pain", "SI3", "BL57");
  if (has("back_heavy")) offer("low_back_pain", "BL57", "SI3");
  if (has("sleep_onset")) offer("sleep", "PC7", "HT7");
  if (symptoms.some(s => s === "sleep" || (s.startsWith("sleep_") && s !== "sleep_onset"))) {
    offer("sleep", "HT7", "PC7");
  }
  if (has("digestion_postmeal")) offer("digestion", "ST36", "SP3");
  if (has("digestion_bloating") || has("digestion_loose_stool")) offer("digestion", "SP3", "ST36");
  if (has("fatigue_eases_with_movement")) offer("fatigue", "BL57", "ST36");
  if (has("fatigue_with_activity") || (has("fatigue_after_rest") && theme.sub_labels?.includes("qi_deficiency"))) {
    offer("fatigue", "ST36", "BL57");
  }
  if (mood("irritation", "irritated")) offer("mood", "LR3", "PC8", "PC6");
  if (mood("restless", "restless")) offer("mood", "PC8", "PC6");
  if (mood("anxiety", "anxious")) offer("mood", "PC6", "PC8");
  const set = plan.night_tsubo_set;
  const since = Date.parse(theme.target_date) - 7 * 86400000;
  const recent = (history || []).filter(row => row.checked_at && row.domain === "loosen" &&
    row.source_mode === "today" && row.target_date < theme.target_date && Date.parse(row.target_date) >= since);
  const byId = id => recent.filter(row => row.item_snapshot?.meta?.rule_id === id);
  const worse = id => byId(id).some(row => row.item_snapshot.meta.felt === "worse");
  const blocked = new Set(recent.filter(row => row.item_snapshot?.meta?.felt === "worse")
    .map(row => row.item_snapshot.meta.point_code || row.item_snapshot.meta.rule_id?.replace(/^guided-/, "")).filter(Boolean));
  // Compare completed days only. A rerender or today's feedback must not
  // replace the exercise in progress. A positive result is concern-specific.
  // The calf exercise needs direct contact and a seated forward reach.
  // Keep the other options available when the legs are already swollen.
  const candidates = choices.filter(({ code }) => !blocked.has(code) &&
    !(code === "BL57" && has("swelling_evening"))).map(({ code, symptom, rank }) => {
    const tried = byId("guided-" + code);
    const good = new Set(tried.filter(row => row.item_snapshot.meta.felt === "better"
      && row.item_snapshot.meta.selection_basis?.symptom === symptom).map(row => row.target_date)).size;
    const last = tried.reduce((day, row) => Math.max(day, Date.parse(row.target_date)), 0);
    const fit = practices[code].patterns.filter(key => theme.sub_labels?.includes(key)).length;
    return { code, symptom, good, last, rank, fit, primary: symptom === theme.symptom_focus };
  }).sort((a, b) => Number(b.good > 0) - Number(a.good > 0)
    || (a.good ? 0 : a.last - b.last)
    || (b.fit - b.rank) - (a.fit - a.rank)
    || a.rank - b.rank || Number(b.primary) - Number(a.primary));
  const best = candidates[0];
  const line = best ? routine(best, theme) : set.line_care;
  const points = (set.points || []).filter(point => !blocked.has(point.code) && (!best || point.code !== best.code));
  const skip = line?.id && worse(line.id);
  if (!best && !skip && points.length === set.points?.length) return plan;
  return { ...plan, night_tsubo_set: { ...set, points, line_care: skip ? null : line,
    primary_action: skip ? null : line, continuity_note: "", lead: skip ? "" : line?.reason || "" } };
}
