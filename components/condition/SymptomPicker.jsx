"use client";

import { Fragment, useId, useRef, useState } from "react";
import { DAILY_SYMPTOM_GROUPS, SYMPTOM_GROUPS } from "@/lib/condition/symptoms";

const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-3 py-2 text-[13px] font-bold leading-5 ring-1 ring-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#408575]";
const selectedChip = "bg-[#E4F3EA] text-[#225B49] ring-[#9DCDB8]";
const unselectedChip = "bg-white text-slate-700 ring-[#DCE7E0] hover:bg-[#F5F9F6]";

export function ConditionChip({ selected, children, className = "", ...props }) {
  return <button type="button" aria-pressed={selected} className={`${chip} justify-center ${selected ? selectedChip : unselectedChip} ${className}`} {...props}>
    {children}
  </button>;
}

export default function SymptomPicker({ value = [], onChange, daily = false, disabled = false }) {
  const [open, setOpen] = useState("");
  const openButton = useRef(null);
  const panelId = useId();
  const groups = daily ? DAILY_SYMPTOM_GROUPS : SYMPTOM_GROUPS;
  const choices = [...groups, { key: "none", label: "特になし" }];
  const openIndex = groups.findIndex(({ key }) => key === open);
  const openGroup = groups[openIndex];
  const rowEnd = Math.min(Math.floor(openIndex / 2) * 2 + 1, choices.length - 1);

  function toggleGroup({ key, options }, button) {
    if (open === key) {
      setOpen("");
      return;
    }
    openButton.current = button;
    setOpen(key);
    if (daily && !options.some(([option]) => value.includes(option)) && !value.includes(key)) {
      onChange([...value.filter(item => item !== "none"), key]);
    }
  }

  function toggleDetail(group, option) {
    const other = value.filter(item => item !== "none" && item !== group.key && item !== option);
    if (!value.includes(option)) {
      onChange([...other, option]);
    } else {
      const hasOtherDetail = group.options.some(([key]) => other.includes(key));
      onChange(daily && !hasOtherDetail ? [...other, group.key] : other);
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {choices.map((group, index) => {
        const count = group.options?.filter(([key]) => value.includes(key)).length || 0;
        const selected = count > 0 || value.includes(group.key);
        const expanded = open === group.key;
        return (
          <Fragment key={group.key}>
            {group.key === "none" ? (
              <ConditionChip selected={selected} disabled={disabled} className={daily ? "col-span-full !rounded-xl" : ""} onClick={() => { setOpen(""); onChange(["none"]); }}>
                {group.label}
              </ConditionChip>
            ) : (
              <button type="button" disabled={disabled} aria-expanded={expanded}
                aria-controls={expanded ? panelId : undefined}
                className={`${chip} justify-between text-left ${selected ? selectedChip : unselectedChip} ${daily ? "!rounded-xl" : ""}`}
                onClick={event => toggleGroup(group, event.currentTarget)}>
                <span>{group.label}</span>
                <span className={`shrink-0 text-[11px] ${daily ? "grid h-5 w-5 place-items-center rounded-full bg-[#E6F0EA] text-[#376655]" : ""}`} aria-label={selected ? `${count || 1}件選択中` : undefined}>
                  {selected ? count || "✓" : expanded ? "−" : "+"}
                </span>
              </button>
            )}

            {openGroup && index === rowEnd ? (
              <fieldset id={panelId} className="col-span-full min-w-0 space-y-2 rounded-2xl border border-[#DAE8DF] bg-[#F5F9F6] px-3 pb-3 pt-1">
                <legend className="px-1 text-[12px] font-bold text-[#376655]">{openGroup.label}{daily ? "の詳細（任意）" : ""}</legend>
                <div className="flex flex-wrap gap-2">
                  {openGroup.options.map(([key, label]) => (
                    <ConditionChip key={key} selected={value.includes(key)} disabled={disabled} onClick={() => toggleDetail(openGroup, key)}>
                      {label}
                    </ConditionChip>
                  ))}
                </div>
                {daily && (value.includes(openGroup.key) || openGroup.options.some(([key]) => value.includes(key))) ? (
                  <button type="button" disabled={disabled} className="min-h-11 px-1 text-xs font-bold text-[#376655] underline underline-offset-4"
                    onClick={() => {
                      onChange(value.filter(item => item !== openGroup.key && !openGroup.options.some(([key]) => key === item)));
                      setOpen("");
                      openButton.current?.focus();
                    }}>
                    {openGroup.label}の選択を外す
                  </button>
                ) : null}
              </fieldset>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
