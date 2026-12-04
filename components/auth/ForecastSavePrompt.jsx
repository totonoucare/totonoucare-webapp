"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { temporarySignupHref } from "@/lib/guestExperienceClient";
import { trackV126 } from "@/lib/experienceFunnelV126";

export default function ForecastSavePrompt({ resultId, targetDate }) {
  const router = useRouter();
  const prompt = useRef(null);
  const seen = useRef(false);
  useEffect(() => {
    seen.current = false;
    if (!prompt.current || typeof IntersectionObserver !== "function") return;
    const key = `v126_save_prompt:${resultId}`;
    const observer = new IntersectionObserver(entries => {
      if (seen.current || !entries.some(entry => entry.isIntersecting)) return;
      seen.current = true;
      observer.disconnect();
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "shown");
      } catch {}
      trackV126("save_prompt_view");
    }, { threshold: 0.35 });
    observer.observe(prompt.current);
    return () => observer.disconnect();
  }, [resultId]);

  function save() {
    trackV126("save_prompt_click", { source: "bar" });
    router.push(temporarySignupHref(`/radar${targetDate ? `?date=${encodeURIComponent(targetDate)}` : ""}`));
  }

  return (
    <aside ref={prompt} className="rounded-[20px] bg-[#F5F9F6] px-4 py-3 ring-1 ring-[#DCE8DD]">
      <p className="text-sm font-bold leading-6 text-[#24564C]">次回もこの体質で予報を見る</p>
      <Button type="button" onClick={save} size="sm" variant="secondary" className="mt-2 min-h-11 w-full">
        無料でログインして保存
      </Button>
    </aside>
  );
}
