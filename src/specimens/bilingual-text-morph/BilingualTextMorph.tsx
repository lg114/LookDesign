"use client";

import React, { useEffect, useState } from "react";
import { MorphLabel } from "@/components/MorphLabel";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type SpecimenLocale = "zh" | "en" | "ja" | "fr";

const LOCALES: { id: SpecimenLocale; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "EN" },
  { id: "ja", label: "日本語" },
  { id: "fr", label: "FR" },
];

const SLOTS: { key: string; labels: Record<SpecimenLocale, string>; isPrimary?: boolean }[] = [
  { key: "overview", labels: { zh: "概览", en: "Overview", ja: "概要", fr: "Aperçu" } },
  { key: "components", labels: { zh: "组件库", en: "Components", ja: "部品一覧", fr: "Composants" } },
  { key: "changelog", labels: { zh: "更新日志", en: "Changelog", ja: "更新履歴", fr: "Nouveautés" } },
  { key: "save", isPrimary: true, labels: { zh: "保存更改", en: "Save changes", ja: "変更を保存", fr: "Enregistrer" } },
];

export function BilingualTextMorph({ interactive = false, large = false, playing = false, compact = false, params }: SpecimenComponentProps) {
  const durationMs = params?.duration ?? 180;
  const blurPx = params?.blur ?? 2.5;
  const staggerMs = params?.stagger ?? 25;
  const [lang, setLang] = useState<SpecimenLocale>("zh");
  const { runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  useEffect(() => {
    if (!runAutoDemo) { if (!interactive) setLang("zh"); return; }
    const id = window.setInterval(() => {
      if (!document.hidden) setLang((p) => LOCALES[(LOCALES.findIndex((o) => o.id === p) + 1) % LOCALES.length].id);
    }, Math.max(1800, 2100 + durationMs + staggerMs * 3));
    return () => window.clearInterval(id);
  }, [runAutoDemo, interactive, durationMs, staggerMs]);

  const isDarkBenchCard = !large && !compact;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={{
        padding: large ? "24px" : compact ? "10px" : "12px",
        background: isDarkBenchCard
          ? "radial-gradient(ellipse at 50% 0%, #1B1B1B 0%, #151515 62%, #131313 100%)"
          : "radial-gradient(ellipse at 50% 0%, #FBF9F5 0%, #F1EFE8 62%, #E7E4DA 100%)",
      }}
    >
      <div onClick={(e) => interactive && e.stopPropagation()} onPointerDown={(e) => interactive && e.stopPropagation()} className={`flex flex-col items-center ${large ? "w-full max-w-[660px] gap-6" : compact ? "w-full gap-2" : "bilingual-card-stack w-full"}`}>
        <div role="group" aria-label="Select specimen language" data-testid="bilingual-specimen-toggle" className={`inline-flex items-center rounded-full p-[3px] ${isDarkBenchCard ? "border border-white/[0.08] bg-white/[0.06]" : "bg-black/[0.06]"}`}>
          {LOCALES.map((opt) => {
            const active = lang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!interactive}
                aria-pressed={active}
                data-locale-option={opt.id}
                onClick={(e) => { if (!interactive) return; e.stopPropagation(); stopAutoDemo(); setLang(opt.id); }}
                className={`rounded-full font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out ${large ? "px-3 py-1 text-[11.5px]" : compact ? "px-1.5 py-0.5 text-[7px]" : "bilingual-card-toggle"} ${interactive ? "cursor-pointer enabled:active:scale-[0.96]" : "pointer-events-none"} ${
                  isDarkBenchCard
                    ? active
                      ? "bg-white text-[#141414] shadow-[0_1px_4px_rgba(0,0,0,0.35)]"
                      : "text-[#A3A3A3]"
                    : active
                      ? "bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                      : "text-[#5B5852] hover:text-[#181715]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div data-testid="bilingual-toolbar-preview" className={`flex items-baseline justify-center bg-[#FAF9F6] text-[#181715] ${large ? "rounded-[18px] px-5 py-3.5 gap-5" : compact ? "rounded-[10px] px-2.5 py-1.5 gap-2" : "bilingual-card-bar"}`} style={{ boxShadow: isDarkBenchCard ? "0 16px 38px rgba(0, 0, 0, 0.52), 0 0 0 1px rgba(255, 255, 255, 0.08)" : "0 0 0 0.5px rgba(0, 0, 0, 0.05), 0 8px 24px rgba(0, 0, 0, 0.05)" }}>
          {(compact ? SLOTS.slice(0, 3) : SLOTS).map((slot, idx) => (
            <span key={slot.key} className={slot.isPrimary ? `inline-flex shrink-0 items-baseline justify-center rounded-full bg-[#181715] font-medium text-[#FAF8F4] ${large ? "px-3.5 py-1.5" : compact ? "px-2 py-0.5" : "bilingual-card-pill"}` : `inline-flex shrink-0 items-baseline font-medium ${idx === 0 ? "text-[#181715]" : "text-[#5B5852]"}`}>
              <MorphLabel labels={slot.labels} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={idx * staggerMs} className={slot.isPrimary ? (large ? "text-[13px] leading-[1.35]" : compact ? "text-[7.5px] leading-[1.35]" : "bilingual-card-label") : large ? "text-[13.5px] leading-[1.35]" : compact ? "text-[8px] leading-[1.35]" : "bilingual-card-label"} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
