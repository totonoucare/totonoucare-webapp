import { GuideBotAvatar } from "@/components/illust/home/HeroGuideBot";
import { buildCheckInGreeting } from "@/lib/condition/checkInGreeting";

const tones = {
  0: "from-[#D9EEE6] via-[#EAF5EE] to-[#F2F8F4]",
  1: "from-[#F2E6C7] via-[#F6EEDA] to-[#FBF8EF]",
  2: "from-[#F1DFD1] via-[#F7EADF] to-[#FCF6F0]",
};

export default function DailyCareIntro({ groups, signal, tomorrow, trial, yesterdayCheckIn, careReady }) {
  const { forecastNote, message } = buildCheckInGreeting({ groups, signal, tomorrow, trial, yesterdayCheckIn, careReady });
  const tone = tones[signal] || tones[0];

  return (
    <header className={`relative isolate -mx-5 -mt-5 overflow-hidden border-b border-[#D9E7DE] bg-gradient-to-br ${tone} px-4 min-[390px]:px-5 ${careReady ? "py-3.5" : "py-5"}`} data-daily-care-intro>
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-12 -z-10 h-[235px] w-[235px] rounded-full border border-white/70 after:absolute after:inset-7 after:rounded-full after:border after:border-white/60" />
      <h2 id="daily-care-heading" className="px-1 text-[21px] font-black leading-snug tracking-tight text-[#203F36]">
        {tomorrow ? "今夜の先回りケア" : "今日のケア"}
      </h2>
      <div className={`grid grid-cols-[61px_minmax(0,1fr)] items-center gap-2 min-[390px]:grid-cols-[70px_minmax(0,1fr)] min-[390px]:gap-3 ${careReady ? "mt-1" : "mt-3.5"}`}>
        <div className="flex flex-col items-center">
          <GuideBotAvatar signal={signal} mood={careReady && !tomorrow ? "complete" : undefined}
            className={careReady ? "h-[60px] w-[60px]" : "h-[71px] w-[71px] min-[390px]:h-[83px] min-[390px]:w-[83px]"} />
          <span className="text-[11px] font-bold leading-none text-[#315D50]">ミモル</span>
        </div>
        <div className="relative rounded-[19px] bg-white/95 px-3.5 py-3 text-[#29483D] shadow-[0_5px_18px_-10px_rgba(36,86,76,0.4)] before:absolute before:-left-1.5 before:top-1/2 before:h-3 before:w-3 before:-translate-y-1/2 before:rotate-45 before:bg-white">
          {forecastNote ? <p className="text-[13px] font-medium leading-relaxed">{forecastNote}</p> : null}
          <p data-mimoru-check-in className={`text-[14px] font-bold leading-relaxed ${forecastNote ? "mt-1.5" : ""}`}>{message}</p>
        </div>
      </div>
    </header>
  );
}
