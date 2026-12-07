import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a pure dark-mode Multilingual Text Morph component and reusable MorphLabel primitive supporting any set of languages (Record<LocaleKey, string> across 中文, EN, 日本語, FR, etc.) so switching languages eases slot widths smoothly, keeps baselines locked, and dissolves with subtle micro-blur and sibling stagger. Every token, copy string, and timing constant below matches the live demo verbatim — adapt styling only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's i18n dictionary structure, font loading setup, header/button components, dark/light theme, and reduced-motion preferences, and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact dark studio demo showcase or integrate MorphLabel into my existing nav/CTA components, (b) the target list of languages to support (default 中文 / EN / 日本語 / FR), and (c) whether to keep width-easing on pill buttons and centered display headings. Wait for my go-ahead.

1. Visual & Material Tokens (exact pure dark studio demo, strictly neutral R = G = B)
- Centered vertical stack on dark surface (#0E0E0E / #141414), text-center, select-none.
- Recessed locale pill switcher (mb-9): inline-flex shrink-0 items-center rounded-full bg-[#0A0A0A] p-[3.5px] with box-shadow: inset 0 1px 4px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08). Each button (中文 | EN | 日本語 | FR): rounded-full px-3.5 py-1.5 text-[12.5px] leading-[1.25] font-medium active:scale-[0.96]; active bg-[#FAFAFA] text-[#0A0A0A] shadow-[0_2px_6px_rgba(0,0,0,0.4)], inactive text-white/50 hover:text-white/85.
- Centered high-contrast display headline: text-[32px] leading-[1.2] font-semibold tracking-[-0.03em] text-[#FAFAFA], MorphLabel align="center" delayMs={0}.
- Subtle caption subline (mt-3): text-[14.5px] leading-[1.45] text-white/45, MorphLabel align="center" delayMs={25}.
- Dual width-easing pill CTAs (mt-8 flex flex-wrap items-baseline justify-center gap-3):
  - Primary pill: inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAFAFA] px-5 py-2.5 text-[14px] leading-[1.3] font-medium text-[#0A0A0A] shadow-[0_6px_20px_rgba(0,0,0,0.35)], containing MorphLabel (delayMs={50}) + lucide-react ArrowRight (h-4 w-4, strokeWidth={2}).
  - Secondary pill: inline-flex shrink-0 items-baseline rounded-full bg-white/[0.07] px-5 py-2.5 text-[14px] leading-[1.3] font-medium text-[#E5E5E5] ring-1 ring-inset ring-white/[0.08], containing MorphLabel (delayMs={75}).

2. MorphLabel Mechanics & Baseline Lock (defaults: duration 180ms, blur 2.5px, stagger 25ms)
- Accept labels: Record<string, string>, lang: string, durationMs = 180, blurPx = 2.5, delayMs = 0, easeWidth = true, align = "left" | "center", className = "".
- Pre-measure every locale's intrinsic CSS layout width off-flow (pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap) in useLayoutEffect via Number.parseFloat(getComputedStyle(el).width) (with el.offsetWidth fallback, Math.ceil), so ancestor scale transforms never skew measured widths. Re-measure on document.fonts.ready and via ResizeObserver on rootRef.current.parentElement. Wait until all widths are > 0 before applying explicit pixel width.
- Apply explicit style.width = widths[activeKey]px on the root span (relative inline-flex shrink-0 items-baseline whitespace-nowrap, plus justify-center when align="center"), transitioning width over durationMs cubic-bezier(0.22, 1, 0.36, 1) with delayMs.
- Keep ONLY the active language span in normal flow (relative inline-block) and place all inactive language spans out of flow (absolute top-0 left-0 for left-aligned, or absolute top-0 inset-x-0 text-center for centered) — avoid inline-grid overlapping tracks, which stretch shorter active labels off-center or clip neighbors.
- Short blurred dissolve: cross-fade opacity (1↔0), micro-blur (0px↔blurPx), and directional translateY (active 0px; inactive idx < activeIdx ? -2px : 2px — never big vertical slides), all sharing durationMs cubic-bezier(0.22, 1, 0.36, 1) delayMs.

3. Keep it cheap & Fallbacks
- Measure widths on mount / font load / parent resize only (zero continuous rAF polling). Only transform, opacity, filter, and the container's explicit width animate during switches.
- Mark inactive spans aria-hidden={!active} with pointer-events: none so screen readers announce only the active language.
- Under prefers-reduced-motion: reduce, apply motion-reduce:!transition-none on root and child spans for instant swaps without blur or width lag.

4. Check
- Switching across 中文 / EN / 日本語 / FR keeps centered headings optically centered, dual pill CTA widths ease smoothly with 25ms sibling stagger (0 → 25 → 50 → 75ms), zero baseline bobbing, and zero text clipping.
- Reduced motion swaps instantaneously with zero console or hydration warnings.`,
  code: `"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface MorphLabelProps {
  labels: Record<string, string>;
  lang: string;
  durationMs?: number;
  blurPx?: number;
  delayMs?: number;
  easeWidth?: boolean;
  align?: "left" | "center";
  className?: string;
}

export function MorphLabel({
  labels,
  lang,
  durationMs = 180,
  blurPx = 2.5,
  delayMs = 0,
  easeWidth = true,
  align = "left",
  className = "",
}: MorphLabelProps) {
  const entries = useMemo(() => Object.entries(labels), [labels]);
  const activeKey = lang in labels ? lang : entries[0]?.[0] ?? "";
  const activeIdx = Math.max(0, entries.findIndex(([k]) => k === activeKey));

  const measureRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const [widths, setWidths] = useState<Record<string, number> | null>(null);
  const labelsKey = entries.map(([k, v]) => \`\${k}:\${v}\`).join("|");

  useLayoutEffect(() => {
    if (!easeWidth) return;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      for (const [k] of entries) {
        const el = measureRefs.current[k];
        if (!el) return;
        const parsed = Number.parseFloat(getComputedStyle(el).width);
        const w = Number.isFinite(parsed) && parsed > 0 ? parsed : el.offsetWidth;
        if (w <= 0) return;
        next[k] = Math.ceil(w);
      }
      setWidths(next);
    };

    measure();
    document.fonts?.ready?.then(measure).catch(() => {});
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && rootRef.current?.parentElement) ro.observe(rootRef.current.parentElement);
    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [labelsKey, easeWidth, className, entries]);

  const targetW = easeWidth ? widths?.[activeKey] : undefined;
  const inactiveCls = align === "center" ? "absolute top-0 inset-x-0 text-center" : "absolute top-0 left-0";

  return (
    <span
      ref={rootRef}
      className={\`relative inline-flex shrink-0 items-baseline whitespace-nowrap motion-reduce:!transition-none \${align === "center" ? "justify-center" : ""} \${className}\`}
      style={{
        width: targetW !== undefined ? \`\${targetW}px\` : undefined,
        transition: targetW !== undefined ? \`width \${durationMs}ms \${EASING} \${delayMs}ms\` : undefined,
      }}
    >
      {easeWidth
        ? entries.map(([k, text]) => (
            <span
              key={\`m-\${k}\`}
              ref={(n) => { measureRefs.current[k] = n; }}
              aria-hidden="true"
              className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap"
            >
              {text}
            </span>
          ))
        : null}
      {entries.map(([k, text], idx) => {
        const active = k === activeKey;
        return (
          <span
            key={k}
            aria-hidden={!active}
            className={\`inline-block whitespace-nowrap motion-reduce:!transition-none \${active ? "relative" : inactiveCls}\`}
            style={{
              pointerEvents: active ? "auto" : "none",
              opacity: active ? 1 : 0,
              filter: active ? "blur(0px)" : \`blur(\${blurPx}px)\`,
              transform: active ? "translateY(0px)" : \`translateY(\${idx < activeIdx ? "-2px" : "2px"})\`,
              transition: \`opacity \${durationMs}ms \${EASING} \${delayMs}ms, filter \${durationMs}ms \${EASING} \${delayMs}ms, transform \${durationMs}ms \${EASING} \${delayMs}ms\`,
            }}
          >
            {text}
          </span>
        );
      })}
    </span>
  );
}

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

export function MultilingualTextMorph({
  durationMs = 180,
  blurPx = 2.5,
  staggerMs = 25,
}: {
  durationMs?: number;
  blurPx?: number;
  staggerMs?: number;
}) {
  const [lang, setLang] = useState<SpecimenLocale>("zh");

  return (
    <div className="relative flex flex-col items-center justify-center px-5 text-center select-none">
      {/* Recessed Dark Locale Switcher */}
      <div
        role="group"
        aria-label="Select language"
        className="mb-9 inline-flex shrink-0 items-center rounded-full bg-[#0A0A0A] p-[3.5px]"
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
              aria-pressed={active}
              onClick={() => setLang(opt.id)}
              className={\`cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] leading-[1.25] font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.96] \${
                active
                  ? "bg-[#FAFAFA] text-[#0A0A0A] shadow-[0_2px_6px_rgba(0,0,0,0.4)]"
                  : "text-white/50 hover:text-white/85"
              }\`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Centered High-Contrast Morph Headline + Subtle Caption */}
      <div className="flex flex-col items-center text-[32px] leading-[1.2] font-semibold tracking-[-0.03em] text-[#FAFAFA]">
        <MorphLabel labels={HEADLINE} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
      </div>

      <p className="mt-3 text-[14.5px] leading-[1.45] text-white/45">
        <MorphLabel labels={SUBLINE} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={staggerMs} align="center" />
      </p>

      {/* Dual Width-Easing Pill CTAs */}
      <div className="mt-8 flex flex-wrap items-baseline justify-center gap-3">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FAFAFA] px-5 py-2.5 text-[14px] leading-[1.3] font-medium text-[#0A0A0A] shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
          <MorphLabel
            labels={PRIMARY_CTA}
            lang={lang}
            durationMs={durationMs}
            blurPx={blurPx}
            delayMs={staggerMs * 2}
            className="text-[14px] leading-[1.3]"
          />
          <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </span>

        <span className="inline-flex shrink-0 items-baseline rounded-full bg-white/[0.07] px-5 py-2.5 text-[14px] leading-[1.3] font-medium text-[#E5E5E5] ring-1 ring-inset ring-white/[0.08]">
          <MorphLabel
            labels={SECONDARY_CTA}
            lang={lang}
            durationMs={durationMs}
            blurPx={blurPx}
            delayMs={staggerMs * 3}
            className="text-[14px] leading-[1.3]"
          />
        </span>
      </div>
    </div>
  );
}`,
  skillMd: `# Multilingual Text Morph

## When to Use
- Dark-mode language switchers, centered display headlines, and width-easing pill CTAs switching across **any number of languages and scripts** (\`中文 / EN / 日本語 / FR\`) where string lengths vary widely and naive swaps cause layout snaps or baseline jumps.

## Visual & Material Tokens (Pure Neutral Dark Studio)
- **Locale Switcher**: \`rounded-full bg-[#0A0A0A] p-[3.5px]\` with \`inset 0 1px 4px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08)\`; active pill \`bg-[#FAFAFA] text-[#0A0A0A] shadow-[0_2px_6px_rgba(0,0,0,0.4)]\`, inactive \`text-white/50 hover:text-white/85\`.
- **Headline & Subline**: \`32px leading-[1.2] font-semibold tracking-[-0.03em] text-[#FAFAFA]\` + \`14.5px leading-[1.45] text-white/45\`, both centered with \`MorphLabel align="center"\`.
- **Dual Pill CTAs**: Primary \`bg-[#FAFAFA] text-[#0A0A0A] shadow-[0_6px_20px_rgba(0,0,0,0.35)]\` with \`ArrowRight\`; secondary \`bg-white/[0.07] text-[#E5E5E5] ring-1 ring-inset ring-white/[0.08]\`.

## Core Motion & Layout Rules
- **Off-flow CSS Width Measurement**: Measure each locale string off-flow via \`Number.parseFloat(getComputedStyle(el).width)\` (fallback \`offsetWidth\`, \`Math.ceil\`) in \`useLayoutEffect\`, re-measuring on \`document.fonts.ready\` and \`ResizeObserver\`.
- **Locked Baseline**: Keep only the active locale span \`relative inline-block\` and position inactive spans \`absolute top-0 left-0\` (or \`inset-x-0 text-center\`).
- **Short Blurred Dissolve & Stagger**: \`180ms cubic-bezier(0.22, 1, 0.36, 1)\`, \`blur(2.5px)\`, \`translateY(±2px)\`, and \`25ms\` sibling stagger (\`0 → 25 → 50 → 75ms\`).`,
};
