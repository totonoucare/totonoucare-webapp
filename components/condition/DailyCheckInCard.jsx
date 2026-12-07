"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import SymptomPicker, { ConditionChip } from "./SymptomPicker";
import { DAILY_MOODS, normalizeCheckIn, symptomDescriptions } from "@/lib/condition/symptoms";

const SEVERITY = { mild: "軽い", moderate: "中くらい", strong: "強い" };
const INITIAL = { symptoms: [], moods: [] };
const timeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export default function DailyCheckInCard({ checkIn, recentSymptoms, loading, loadError, onReload, onSave }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const current = draft || checkIn || INITIAL;
  const moods = DAILY_MOODS.filter(([key]) => current.moods.includes(key)).map(([, label]) => label);
  const saved = checkIn && !draft;
  const ready = Boolean(current.symptoms.length);

  function toggleMood(key) {
    const rest = current.moods.filter(value => value !== "steady" && value !== key);
    const selected = current.moods.includes(key);
    const values = selected ? rest : key === "steady" ? [key] : [...rest, key];
    setDraft({ ...current, moods: values });
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const input = normalizeCheckIn(current);
    if (!input) return;
    setError("");
    setSaving(true);
    try {
      await onSave(input);
      setDraft(null);
    } catch (e) {
      setError(e?.message || "記録を保存できませんでした。");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="mt-4 text-sm text-slate-600" role="status">今日の記録を確認中…</p>;
  if (loadError) return <div className="mt-4 rounded-2xl bg-[#F5F9F6] px-4 py-2 text-sm text-slate-700">
    <p role="status">{loadError}</p>
    <button type="button" onClick={onReload} className="min-h-11 font-bold text-[#24564C] underline underline-offset-4">読み込み直す</button>
  </div>;

  if (saved) {
    const labels = current.symptoms.includes("none") ? ["不調は特になし"] : symptomDescriptions(current.symptoms);
    return <section className="mt-3 rounded-[20px] border border-[#DAE8DF] bg-[#F5F9F6] px-4 py-2.5" aria-label="今日の体調記録">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-[#426758]">今日 {timeFormat.format(new Date(checkIn.recorded_at))}の記録</p>
        <button type="button" onClick={() => { setError(""); setDraft(checkIn); }}
          className="min-h-10 px-1 text-xs font-bold text-[#24564C] underline underline-offset-4">記録を編集</button>
      </div>
      <p className="text-sm font-bold leading-6 text-slate-800">{[...labels, SEVERITY[current.severity], ...moods].filter(Boolean).join("・")}</p>
    </section>;
  }

  const shortcuts = recentSymptoms.filter(value => {
    if (current.symptoms.includes(value)) return false;
    const selected = current.symptoms.filter(item => item !== "none");
    return normalizeCheckIn({ symptoms: [...selected, value], moods: current.moods })?.symptoms.includes(value);
  });
  return (
    <form className="mt-5 space-y-5" onSubmit={save} aria-label="今日の体調を記録">
      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 text-[14px] font-black text-[#203F36]">今の不調</legend>
        {shortcuts.length ? (
          <div className="border-l-2 border-[#AACEBF] pl-2.5">
            <p className="mb-1.5 text-[11px] font-bold text-[#426758]">最近選んだ不調</p>
            <div className="flex flex-wrap gap-1.5">
              {shortcuts.map(value => (
                <ConditionChip key={value} selected={false} disabled={saving} className="!rounded-xl !bg-[#F1F7F3] text-left" onClick={() => {
                  const symptoms = [...current.symptoms.filter(item => item !== "none"), value];
                  setDraft({ ...current, symptoms: normalizeCheckIn({ symptoms, moods: current.moods }).symptoms });
                }}>
                  {symptomDescriptions([value])[0]}
                </ConditionChip>
              ))}
            </div>
          </div>
        ) : null}
        <SymptomPicker value={current.symptoms} onChange={symptoms => setDraft({ ...current, symptoms })} daily disabled={saving} />
      </fieldset>
      {current.symptoms.length > 0 && !current.symptoms.includes("none") && <fieldset>
        <legend className="mb-2 text-sm font-bold">今の不調の強さ（任意）</legend>
        <div className="flex gap-2">{Object.entries(SEVERITY).map(([value, label]) =>
          <ConditionChip key={value} disabled={saving} selected={current.severity === value}
            onClick={() => setDraft({ ...current, severity: current.severity === value ? null : value })}>{label}</ConditionChip>
        )}</div>
      </fieldset>}
      <fieldset className="min-w-0">
        <legend className="mb-2 text-[14px] font-black text-[#203F36]">今の気分 <span className="ml-1 text-xs font-medium text-slate-500">任意</span></legend>
        <div className="flex flex-wrap gap-2">
          {DAILY_MOODS.map(([key, label]) => (
            <ConditionChip key={key} selected={current.moods.includes(key)} disabled={saving} className="!rounded-full" onClick={() => toggleMood(key)}>{label}</ConditionChip>
          ))}
        </div>
      </fieldset>
      {error ? <p role="alert" className="text-sm leading-6 text-[#9D3F2B]">{error}</p> : null}
      <div className="flex items-center gap-2">
        {checkIn ? <Button type="button" variant="ghost" disabled={saving} onClick={() => { setError(""); setDraft(null); }}>戻る</Button> : null}
        <Button type="submit" className="flex-1" disabled={saving || !ready}>{saving ? "記録中…" : "記録してケアを見る"}</Button>
      </div>
    </form>
  );
}
