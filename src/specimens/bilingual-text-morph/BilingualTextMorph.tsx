"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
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

const NAV_ITEMS: Record<SpecimenLocale, string>[] = [
  { zh: "产品", en: "Product", ja: "製品", fr: "Produit" },
  { zh: "定价", en: "Pricing", ja: "料金", fr: "Tarifs" },
  { zh: "文档", en: "Docs", ja: "文書", fr: "Docs" },
];

const EYEBROW_LABELS: Record<SpecimenLocale, string> = {
  zh: "2.4 版本现已发布",
  en: "Version 2.4 live",
  ja: "v2.4 提供開始",
  fr: "Version 2.4 en ligne",
};

const HERO_LINE_1: Record<SpecimenLocale, string> = {
  zh: "让全球产品的界面切换",
  en: "Interfaces built to scale",
  ja: "世界のプロダクトに",
  fr: "Des interfaces pensées",
};

const HERO_LINE_2: Record<SpecimenLocale, string> = {
  zh: "在每一种语言下都从容优雅",
  en: "across every language.",
  ja: "滑らかな言語体験を。",
  fr: "pour chaque langue.",
};

const HERO_SUB: Record<SpecimenLocale, string> = {
  zh: "跨语言基线锁定与平滑宽度过渡",
  en: "Baseline-locked layout with zero jump",
  ja: "レイアウト崩れのない多言語トランジション",
  fr: "Transition fluide sans décalage de ligne",
};

const PRIMARY_CTA: Record<SpecimenLocale, string> = {
  zh: "免费开始",
  en: "Get started",
  ja: "無料で始める",
  fr: "Commencer",
};

const SECONDARY_CTA: Record<SpecimenLocale, string> = {
  zh: "预约演示",
  en: "Book demo",
  ja: "デモを見る",
  fr: "Voir la démo",
};

const TRUST_FEATURES: Record<SpecimenLocale, string>[] = [
  { zh: "零布局抖动", en: "Zero layout shift", ja: "レイアウト崩れなし", fr: "Zéro saut visuel" },
  { zh: "基线精确锁定", en: "Baseline locked", ja: "ベースライン固定", fr: "Alignement stable" },
  { zh: "亚像素平滑缓动", en: "Fluid width easing", ja: "滑らかな幅遷移", fr: "Largeur fluide" },
];

const METRICS_CARDS: { value: string; label: Record<SpecimenLocale, string> }[] = [
  { value: "40+", label: { zh: "受支持语种", en: "Locales ready", ja: "対応言語", fr: "Langues prêtes" } },
  { value: "180ms", label: { zh: "过渡响应", en: "Dissolve curve", ja: "遷移速度", fr: "Transition douce" } },
  { value: "0px", label: { zh: "基线位移", en: "Baseline drift", ja: "基線ズレ", fr: "Décalage ligne" } },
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

  const localeSwitcher = (
    <div
      role="group"
      aria-label="Select specimen language"
      data-testid="bilingual-specimen-toggle"
      className={`inline-flex shrink-0 items-center rounded-full bg-black/[0.055] ${compact ? "p-[2px]" : "p-[2.5px]"}`}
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
            onClick={(e) => { if (!interactive) return; e.stopPropagation(); stopAutoDemo(); setLang(opt.id); }}
            className={`rounded-full font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out ${large ? "px-2.5 py-1 text-[11px] leading-[1.25]" : compact ? "px-1.5 py-0.5 text-[7px]" : "bilingual-card-toggle"} ${interactive ? "cursor-pointer enabled:active:scale-[0.96]" : "pointer-events-none"} ${
              active
                ? "bg-white text-[#0B1220] shadow-[0_1px_2px_rgba(15,23,42,0.12)]"
                : "text-[#64748B] hover:text-[#0B1220]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden select-none ${large ? "p-4 sm:p-6" : compact ? "p-2.5" : "p-2 sm:p-3"}`}
    >
      <div
        onClick={(e) => interactive && e.stopPropagation()}
        onPointerDown={(e) => interactive && e.stopPropagation()}
        className={`flex flex-col overflow-hidden bg-[#FCFDFF] ${large ? "w-full max-w-[660px] rounded-[20px]" : compact ? "w-full rounded-[12px]" : "bilingual-card-window"}`}
        style={{
          boxShadow: isDarkBenchCard
            ? "0 22px 48px rgba(0, 0, 0, 0.56), 0 0 0 1px rgba(255, 255, 255, 0.08)"
            : "0 24px 64px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.1)",
        }}
      >
        {/* Top Browser / App Navbar */}
        <header className={`flex flex-wrap items-center justify-between border-b border-black/[0.06] bg-[#F5F8FC] ${large ? "gap-3 px-4 py-3 sm:px-6" : compact ? "gap-1.5 px-2.5 py-1.5" : "bilingual-card-header"}`}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span aria-hidden="true" className={`inline-block rounded-full bg-[#2563EB] ${large ? "h-2.5 w-2.5" : compact ? "h-1.5 w-1.5" : "bilingual-card-dot"}`} />
              <span className={`font-semibold tracking-[-0.02em] text-[#0B1220] ${large ? "text-[13px]" : compact ? "text-[8px]" : "bilingual-card-meta"}`}>Kinetix</span>
            </span>
            {!compact ? (
              <nav aria-label="Landing sections" className={`${large ? "hidden sm:flex gap-5" : "card-wide-only bilingual-card-nav"} items-baseline text-[#526075]`}>
                {NAV_ITEMS.map((labels, idx) => (
                  <span key={idx} className="inline-flex items-baseline font-medium">
                    <MorphLabel
                      labels={labels}
                      lang={lang}
                      durationMs={durationMs}
                      blurPx={blurPx}
                      delayMs={idx * staggerMs}
                      className={large ? "text-[12.5px] leading-[1.3]" : "bilingual-card-meta"}
                    />
                  </span>
                ))}
              </nav>
            ) : null}
          </div>
          {localeSwitcher}
        </header>

        {/* Centered SaaS Landing Page Hero */}
        <div
          className={`flex flex-col items-center text-center ${large ? "gap-3.5 px-5 py-7 sm:px-10 sm:py-9" : compact ? "gap-1.5 px-3 py-3" : "bilingual-card-hero"}`}
          style={{
            background: "radial-gradient(ellipse at 50% -15%, rgba(59, 130, 246, 0.08) 0%, rgba(252, 253, 255, 0) 68%)",
          }}
        >
          <span className={`inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/20 bg-[#EFF6FF] font-medium text-[#1D4ED8] ${large ? "px-3 py-1 text-[11.5px] leading-[1.3]" : compact ? "px-2 py-0.5 text-[7px]" : "bilingual-card-eyebrow"}`}>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
            <MorphLabel
              labels={EYEBROW_LABELS}
              lang={lang}
              durationMs={durationMs}
              blurPx={blurPx}
              delayMs={0}
              align="center"
            />
          </span>

          <div className={`flex flex-col items-center font-semibold tracking-[-0.028em] text-[#0B1220] ${large ? "text-[22px] leading-[1.2] sm:text-[29px]" : compact ? "text-[10px] leading-[1.2]" : "bilingual-card-h1"}`}>
            <MorphLabel labels={HERO_LINE_1} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
            <MorphLabel labels={HERO_LINE_2} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={staggerMs} align="center" />
          </div>

          <p className={`text-[#526075] ${large ? "text-[13.5px] leading-[1.45]" : compact ? "text-[7px] leading-[1.3]" : "bilingual-card-sub"}`}>
            <MorphLabel
              labels={HERO_SUB}
              lang={lang}
              durationMs={durationMs}
              blurPx={blurPx}
              delayMs={staggerMs * 1.5}
              align="center"
            />
          </p>

          <div
            data-testid="bilingual-toolbar-preview"
            className={`flex flex-wrap items-baseline justify-center ${large ? "mt-1.5 gap-3" : compact ? "mt-1 gap-1.5" : "mt-0.5 bilingual-card-nav"}`}
          >
            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0F172A] font-medium text-white ${large ? "px-4 py-2 text-[13px] leading-[1.3]" : compact ? "px-2 py-0.5 text-[7px]" : "bilingual-card-pill"}`}>
              <MorphLabel
                labels={PRIMARY_CTA}
                lang={lang}
                durationMs={durationMs}
                blurPx={blurPx}
                delayMs={staggerMs * 2}
                className={large ? "text-[13px] leading-[1.3]" : compact ? "text-[7px] leading-[1.3]" : "bilingual-card-label"}
              />
              <ArrowRight className={large ? "h-3.5 w-3.5" : "h-[0.9em] w-[0.9em]"} strokeWidth={2} aria-hidden="true" />
            </span>

            <span className={`inline-flex shrink-0 items-baseline rounded-full border border-black/[0.12] bg-white font-medium text-[#0F172A] ${large ? "px-4 py-2 text-[13px] leading-[1.3]" : compact ? "px-2 py-0.5 text-[7px]" : "bilingual-card-pill"}`}>
              <MorphLabel
                labels={SECONDARY_CTA}
                lang={lang}
                durationMs={durationMs}
                blurPx={blurPx}
                delayMs={staggerMs * 3}
                className={large ? "text-[13px] leading-[1.3]" : compact ? "text-[7px] leading-[1.3]" : "bilingual-card-label"}
              />
            </span>
          </div>

          {large ? (
            <div className="mt-4 grid w-full max-w-[480px] grid-cols-3 gap-2.5 text-left">
              {METRICS_CARDS.map((card, idx) => (
                <div key={card.value} className="rounded-[12px] border border-black/[0.06] bg-[#F8FAFC] px-3 py-2.5">
                  <div className="text-[15px] font-semibold tracking-[-0.02em] text-[#0B1220] tabular-nums">{card.value}</div>
                  <div className="mt-0.5 text-[11px] font-medium text-[#64748B]">
                    <MorphLabel
                      labels={card.label}
                      lang={lang}
                      durationMs={durationMs}
                      blurPx={blurPx}
                      delayMs={(idx + 1) * staggerMs}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Bottom Trust Strip */}
        {!compact ? (
          <footer className={`${large ? "flex flex-wrap justify-center gap-x-6 gap-y-2 px-6 py-3 text-[11.5px]" : "card-wide-only bilingual-card-footer justify-center gap-5"} items-center border-t border-black/[0.06] bg-[#F6F8FC] text-[#526075]`}>
            {TRUST_FEATURES.map((labels, idx) => (
              <span key={idx} className="inline-flex items-center gap-1 font-medium">
                <Check className="h-[0.95em] w-[0.95em] text-[#16A34A]" strokeWidth={2.2} aria-hidden="true" />
                <MorphLabel
                  labels={labels}
                  lang={lang}
                  durationMs={durationMs}
                  blurPx={blurPx}
                  delayMs={idx * staggerMs}
                />
              </span>
            ))}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
