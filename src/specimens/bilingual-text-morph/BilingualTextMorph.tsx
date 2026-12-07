"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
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

const HEADLINE: Record<SpecimenLocale, string> = {
  zh: "让界面切换从容优雅",
  en: "Built for every language",
  ja: "滑らかな言語体験を",
  fr: "Pensé pour chaque langue",
};

const SUBLINE: Record<SpecimenLocale, string> = {
  zh: "基线精确锁定 · 零布局抖动",
  en: "Locked baseline · Zero layout shift",
  ja: "ベースライン固定 · 崩れなし",
  fr: "Alignement stable · Zéro saut",
};

const PRIMARY_CTA: Record<SpecimenLocale, string> = {
  zh: "免费开始",
  en: "Get started",
  ja: "無料で始める",
  fr: "Commencer",
};

const SECONDARY_CTA: Record<SpecimenLocale, string> = {
  zh: "查看文档",
  en: "Read docs",
  ja: "ドキュメント",
  fr: "Documentation",
};

export function BilingualTextMorph({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
}: SpecimenComponentProps) {
  const durationMs = params?.duration ?? 180;
  const blurPx = params?.blur ?? 2.5;
  const staggerMs = params?.stagger ?? 25;
  const [lang, setLang] = useState<SpecimenLocale>("zh");
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) setLang("zh");
      return;
    }
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setLang((p) => LOCALES[(LOCALES.findIndex((o) => o.id === p) + 1) % LOCALES.length].id);
      }
    }, Math.max(1800, 2100 + durationMs + staggerMs * 3));
    return () => window.clearInterval(id);
  }, [runAutoDemo, userTookControl, durationMs, staggerMs]);

  const localeSwitcher = (
    <div
      role="group"
      aria-label="Select specimen language"
      data-testid="bilingual-specimen-toggle"
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={(e) => interactive && e.stopPropagation()}
      className={`inline-flex shrink-0 items-center rounded-full bg-[#0A0A0A] ${
        large ? "p-[3.5px]" : compact ? "p-[2px]" : "p-[3px]"
      }`}
      style={{
        boxShadow: "inset 0 1px 4px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.08)",
      }}
    >
      {LOCALES.map((opt) => {
        const active = lang === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={!interactive}
            aria-pressed={active}
            data-locale-option={opt.id}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              setLang(opt.id);
            }}
            className={`rounded-full font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out ${
              large
                ? "px-3.5 py-1.5 text-[12.5px] leading-[1.25]"
                : compact
                  ? "px-1.5 py-0.5 text-[8px]"
                  : "morph-pure-toggle"
            } ${interactive ? "cursor-pointer enabled:active:scale-[0.96]" : "pointer-events-none"} ${
              active
                ? "bg-[#FAFAFA] text-[#0A0A0A] shadow-[0_2px_6px_rgba(0,0,0,0.4)]"
                : "text-white/50 hover:text-white/85"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 select-none">
        {localeSwitcher}
        <div className="text-[12px] font-medium text-white">
          <MorphLabel labels={HEADLINE} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 text-center select-none">
      {/* Recessed Dark Locale Switcher */}
      <div className={large ? "mb-9" : "mb-6"}>{localeSwitcher}</div>

      {/* Centered High-Contrast Morph Headline + Subtle Caption */}
      <div
        className={`flex flex-col items-center font-semibold tracking-[-0.03em] text-[#FAFAFA] ${
          large ? "text-[32px] leading-[1.2]" : "morph-pure-h1"
        }`}
      >
        <MorphLabel labels={HEADLINE} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
      </div>

      <p
        className={`text-white/45 ${
          large ? "mt-3 text-[14.5px] leading-[1.45]" : "morph-pure-sub mt-2"
        }`}
      >
        <MorphLabel
          labels={SUBLINE}
          lang={lang}
          durationMs={durationMs}
          blurPx={blurPx}
          delayMs={staggerMs}
          align="center"
        />
      </p>

      {/* Dual Width-Easing Pill CTAs */}
      <div
        data-testid="bilingual-toolbar-preview"
        className={`flex flex-wrap items-baseline justify-center ${
          large ? "mt-8 gap-3" : "mt-6 gap-2.5"
        }`}
      >
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAFAFA] font-medium text-[#0A0A0A] shadow-[0_6px_20px_rgba(0,0,0,0.35)] ${
            large ? "px-5 py-2.5 text-[14px] leading-[1.3]" : "morph-pure-pill"
          }`}
        >
          <MorphLabel
            labels={PRIMARY_CTA}
            lang={lang}
            durationMs={durationMs}
            blurPx={blurPx}
            delayMs={staggerMs * 2}
            className={large ? "text-[14px] leading-[1.3]" : "morph-pure-pill-label"}
          />
          <ArrowRight className={large ? "h-4 w-4" : "h-[0.95em] w-[0.95em]"} strokeWidth={2} aria-hidden="true" />
        </span>

        <span
          className={`inline-flex shrink-0 items-baseline rounded-full bg-white/[0.07] font-medium text-[#E5E5E5] ring-1 ring-inset ring-white/[0.08] ${
            large ? "px-5 py-2.5 text-[14px] leading-[1.3]" : "morph-pure-pill"
          }`}
        >
          <MorphLabel
            labels={SECONDARY_CTA}
            lang={lang}
            durationMs={durationMs}
            blurPx={blurPx}
            delayMs={staggerMs * 3}
            className={large ? "text-[14px] leading-[1.3]" : "morph-pure-pill-label"}
          />
        </span>
      </div>
    </div>
  );
}
