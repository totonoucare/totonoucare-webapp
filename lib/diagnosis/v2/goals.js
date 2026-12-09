import { FREQ5_OPTIONS, answerScore } from "./questions.js";
import { scoreDiagnosis } from "./scoring.js";

export const GOALS = [
  ["fatigue_easy", "夕方まで自分のペースで動きたい", "qi_deficiency"],
  ["recovery_lag", "朝、前日の疲れを持ち越さずに起きたい", "qi_deficiency"],
  ["body_heaviness", "手足の重さが気にならず外出したい", "fluid_damp"],
  ["stress_variability", "緊張する日も落ち着いて過ごしたい", "qi_stagnation"],
  ["fixed_discomfort", "こわばりを気にせず動きたい", "blood_stasis"],
  ["visual_depletion", "目を使う作業を楽に続けたい", "blood_deficiency"],
  ["general_dryness", "乾きが気になる日を減らしたい", "fluid_deficiency"],
];

const GOAL_HABITS = {
  fatigue_easy: {
    title: "日中に力をつくる食事の配分",
    why: "気の不足を整える手がかりは、日中の活動に使える力を食事から確保することです。",
    practice: "朝や昼を軽く済ませがちなら、まず一食を選び、ごはんやパンに卵・豆腐など食べ慣れた主菜を組み合わせます。夕食まで同じペースで動けるか、食事を変えた日と普段の日を比べてみましょう。",
  },
  recovery_lag: {
    title: "朝の時刻から睡眠のリズムを整える",
    why: "翌朝に疲れを残しやすいときは、体が活動を始める時刻と、夜に休息へ移る時刻を毎日そろえやすくします。",
    practice: "まず起きる時刻を決め、起床したらカーテンを開けて朝の光を取り入れます。休日も大きくずらさず、翌朝の疲れの残り方を比べてみましょう。",
  },
  body_heaviness: {
    title: "脚を動かす時間を普段の動線に作る",
    why: "ふくらはぎは歩くときに収縮し、脚から血液を戻す働きに関わります。座る時間が長い日は、その働きを使う場面を日課の中に作ります。",
    practice: "昼食後や帰宅後など、続けやすい用事を一つ選び、いつもの道を無理なく歩ける範囲で歩いてみましょう。夕方の足取りが変わるかを目安にします。",
  },
  stress_variability: {
    title: "平静なときに、力を抜く動きを覚える",
    why: "気の滞りは、気持ちが切り替わっても胸や肩に張りが残りやすい傾向です。緊張が弱い場面で、力の入り方を変える練習をします。",
    practice: "机に座るなど毎日ある場面で、腕を机に預けたまま、息を吐いて肩と胸の力がゆるむ感覚を確かめます。慣れたら、電話や会話の最中にも同じ姿勢を試し、用事のあとに張りが残る時間を見てみましょう。",
  },
  fixed_discomfort: {
    title: "同じ場所に負担をかける作業環境を変える",
    why: "同じ場所にこわばりが残るときは、その場所で繰り返し体を支えている作業に目を向けます。",
    practice: "机仕事なら、画面を正面に置き、キーボードを肘が体の近くに収まる位置に移します。荷物を持つ作業なら、いつも使う側に重さが偏らない持ち方を試し、同じ作業でこわばり始める時間を比べてみましょう。",
  },
  visual_depletion: {
    title: "近くを見続ける負担が少ない机にする",
    why: "目を使うたび疲れがたまるときは、同じ近さにピントを合わせ続ける作業の条件を変えます。",
    practice: "よく使う画面で文字を一段階大きくして、前のめりにならず、目から画面を離せる位置を探します。普段と同じ長さの作業で、かすみや疲れが出るまでの時間を比べてみましょう。",
  },
  general_dryness: {
    title: "長くいる場所で、乾きが続く条件を変える",
    why: "潤いの不足が気になるときは、普段の水分の取り方と、乾いた風に長く当たる場面を見直します。",
    practice: "食事や作業の始まりなど、毎日同じ場面で水分をとれるようにします。暖房や空調が顔に直接当たる席なら風向きや座る位置を変え、いつも乾きを感じる時間帯にどう変わるか確かめましょう。",
  },
};

const MEAL_COMFORT_HABIT = {
  title: "食後に重くならない昼の食べ方を見つける",
  why: "食後に張りやだるさが出る傾向があります。東洋医学では、食べたものを力に変える働きを整えることが、動ける時間を保つ土台になると考えます。",
  practice: "昼に油の多い一皿で済ませがちなら、食べ慣れた主食と温かい主菜を、食べやすい量で取る日に変えてみます。午後に空腹が出るなら小さな補食を用意し、食後の重さと夕方の疲れを普段の日と比べましょう。",
};

const STEADY_MOVEMENT_HABIT = {
  title: "翌日に疲れを残さない活動量から、体力を育てる",
  why: "少し動くと楽になりやすい傾向があります。余裕を残せる強さで活動を続けることが、夕方まで動くための土台になります。",
  practice: "通勤や買い物など、いつもの用事の中で平坦な道を会話できる速さで、まず5分を目安に歩きます。その日と翌朝に疲れが増えない長さで続け、夕方まで動ける時間がどう変わるかを見てみましょう。",
};

export function habitForAnswer(answers, key) {
  const heavyAfterMeals = answerScore(answers?.postmeal_burden) >= 0.5;
  if (key === "fatigue_easy") {
    if (heavyAfterMeals) return MEAL_COMFORT_HABIT;
    if (answers?.movement_response === "easier" && answerScore(answers?.recovery_lag) < 0.75) {
      return STEADY_MOVEMENT_HABIT;
    }
  }
  if (key === "body_heaviness" && answers?.movement_response === "more_tired") {
    return {
      title: "長く座る・立つ作業を、一つの姿勢に偏らせない",
      why: "少し動くほど疲れやすい場合は、同じ姿勢で脚に負担がかかる生活パターンを見直します。",
      practice: "座り仕事なら足裏が床につく高さに椅子を合わせ、片足に体重をかけ続けずに作業できるようにします。立ち仕事なら、作業台の高さや物の置き方を見直し、片側で支え続ける場面を減らして、夕方の脚の重さを確かめましょう。",
    };
  }
  return GOAL_HABITS[key];
}

export function goalOptions(answers) {
  return GOALS.map(([key, label, material]) => ({
    key, label, material, level: FREQ5_OPTIONS.findIndex(option => option.value === answers?.[key]),
  })).filter(option => option.level > 0).sort((a, b) => b.level - a.level);
}

export function goalProjection(answers, key) {
  const goal = goalOptions(answers).find(item => item.key === key);
  if (!goal) return null;
  const next = FREQ5_OPTIONS[goal.level - 1];
  return { ...goal, habit: habitForAnswer(answers, goal.key), currentLabel: FREQ5_OPTIONS[goal.level].label, nextLabel: next.label,
    target: scoreDiagnosis({ ...answers, [key]: next.value }).material_scores[goal.material] };
}
