"use client";

import { useState } from "react";
import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";
import { IconChevron } from "@/components/illust/icons/app";
import CareExplanationDetails from "./CareExplanationDetails";
import InsightPanel from "./InsightPanel";
import { useMimoru } from "./MimoruProvider";

export default function CareComment({ context, explanation, insight, requestExplanation, fallbackReason, fallbackGuidance }) {
  const mimoru = useMimoru();
  const [opened, setOpened] = useState(false);
  const canConsult = Boolean(context && mimoru?.userId);
  if (!canConsult && !explanation && !fallbackReason && !fallbackGuidance) return null;

  const waiting = canConsult && insight.loading && !explanation;
  const reason = explanation?.reason || (!waiting && fallbackReason);
  const guidance = explanation?.guidance || (!waiting && fallbackGuidance);
  return (
    <details data-care-comment className="group/care-comment mt-3 w-full min-w-0 rounded-[14px] bg-white/85 text-left ring-1 ring-inset ring-[#DCE9DF]"
      onClick={event => event.stopPropagation()}
      onToggle={event => {
        if (event.target !== event.currentTarget) return;
        const open = event.currentTarget.open;
        setOpened(open);
        if (open && canConsult) requestExplanation();
      }}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-[14px] px-2.5 py-1.5 text-[13px] font-bold text-[#24473B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#428D78] [&::-webkit-details-marker]:hidden">
        <GuideBotAvatar className="h-7 w-7 shrink-0" />
        このケアを選んだ理由
        <IconChevron className="ml-auto h-4 w-4 shrink-0 group-open/care-comment:rotate-90" />
      </summary>
      {opened && (
        <div className="space-y-2 border-t border-[#E3EDE6] p-3 text-[13px] leading-6 text-[#24473B]">
          <div aria-live="polite" className="space-y-1">
            {reason && <p data-mimoru-care-reason={explanation?.reason ? true : undefined}>{reason}</p>}
            {guidance && guidance !== reason && <p>{guidance}</p>}
            {!reason && !guidance && !waiting && !insight.error && <p>このケアの解説はまだ用意できていないよ。</p>}
          </div>
          {(explanation?.theory || explanation?.check) && (
            <CareExplanationDetails
              explanation={{ item_key: explanation.item_key, theory: explanation.theory, check: explanation.check }}
              title="詳しい解説"
              tone="#2F6654"
            />
          )}
          {canConsult && !insight.data && <InsightPanel insight={insight} part="forecast" statusOnly />}
          {canConsult && (
            <button type="button" onClick={event => mimoru.openChat({ context, trigger: event.currentTarget })}
              aria-haspopup={mimoru.guest ? undefined : "dialog"}
              className="min-h-10 text-xs font-bold text-[#2F6F5E] underline underline-offset-4">
              ミモルにもう少し聞く
            </button>
          )}
        </div>
      )}
    </details>
  );
}
