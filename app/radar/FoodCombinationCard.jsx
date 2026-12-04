import { createElement as h } from "react";
import CareExplanationDetails from "@/components/mimoru/CareExplanationDetails";

// A pair is a proposal; the existing action controls record each ingredient.
export default function FoodCombinationCard({ card, actions = [], targets = actions, recordLabels = null, explanation = null, explanationFor, renderAction, renderQuestion, proposalQuestion = null }) {
  const proposal = card.proposal;
  if (!proposal) return null;
  const actionFor = index => actions.find(item => item.meta?.order === index + 1) || (actions.some(item => item.meta?.order) ? null : actions[index]);
  const names = proposal.focus_ingredients || card.items || [];
  const ingredients = names.join(" ＋ ");
  const reason = explanation?.reason || (recordLabels ? proposal.public_reason : null);
  return h("div", { className: "mt-3 rounded-[18px] bg-[#FFF5E6] p-3.5 ring-1 ring-[#F1E5D1]" },
    h("h3", { className: "text-[20px] font-black leading-7 text-slate-900" }, proposal.meal_example || ingredients),
    recordLabels?.length ? h("p", { className: "mt-1.5 text-[12px] font-bold leading-5 text-[#825816]" },
      "選定に使った記録　", recordLabels.join("・")) : null,
    reason ? h("p", { className: "mt-2 text-[12px] font-medium leading-6 text-slate-600", "data-mimoru-care-reason": explanation?.reason ? true : undefined }, reason) : null,
    h("div", { className: "mt-2 border-l-2 border-[#E8C990] pl-3" },
      proposal.meal_example && ingredients ? h("p", { className: "text-[12px] font-bold leading-5 text-slate-700" }, ingredients) : null,
      proposal.preparation ? h("p", { className: "mt-1 text-[12px] font-medium leading-6 text-slate-600" }, proposal.preparation) : null,
      proposal.additional_foods?.length ? h("p", { className: "mt-1 text-[11px] font-medium leading-5 text-slate-500" }, `一緒に使うもの：${proposal.additional_foods.join("・")}`) : null,
    ),
    h(CareExplanationDetails, { explanation, tone: "#9A6B20" }),
    proposalQuestion,
    targets.length ? h("div", { className: "mt-3 border-t border-[#EEDFC7] pt-3" },
      h("div", { className: "mb-2 text-[11px] font-medium text-slate-500" }, actions.length ? "実際に食べた食材を記録" : "食材ごとの取り入れ方"),
      h("div", { className: "space-y-2" }, ...(card.items || []).map((name, index) =>
        h("div", { key: name, role: "group", "aria-label": `${name}の摂取記録`, className: "min-w-0 rounded-[12px] bg-white/85 px-3 py-1.5" },
          h("div", { className: "flex min-h-[44px] min-w-0 flex-wrap items-center justify-between gap-3" },
            h("span", { className: "min-w-0 flex-1 basis-[7em] text-[13px] font-bold text-slate-700" }, name),
            renderAction(actionFor(index), { compact: true, withQuestion: false }),
          ),
          explanationFor?.(targets[index])?.reason ? h("p", { className: "mt-2 text-[12px] font-medium leading-6 text-slate-600", "data-mimoru-care-reason": true }, explanationFor(targets[index]).reason) : null,
          h(CareExplanationDetails, { explanation: explanationFor?.(targets[index]), tone: "#9A6B20" }),
          renderQuestion?.(targets[index], { showReason: false }),
        ),
      )),
    ) : null,
  );
}
