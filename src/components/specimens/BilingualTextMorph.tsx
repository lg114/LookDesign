"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MorphLabel } from "@/components/MorphLabel";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface BilingualTextMorphProps {
  interactive?: boolean;
  large?: boolean;
  playing?: boolean;
  compact?: boolean;
  params?: Record<string, number>;
}

type SpecimenLocale = "zh" | "en" | "ja" | "fr";

const LOCALE_OPTIONS: { id: SpecimenLocale; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "EN" },
  { id: "ja", label: "日本語" },
  { id: "fr", label: "FR" },
];

interface MultilingualSlot {
  key: string;
  labels: Record<SpecimenLocale, string>;
  isPrimary?: boolean;
}

const TOOLBAR_SLOTS: MultilingualSlot[] = [
  {
    key: "overview",
    labels: {
      zh: "概览",
      en: "Overview",
      ja: "概要",
      fr: "Aperçu",
    },
  },
  {
    key: "components",
    labels: {
      zh: "组件库",
      en: "Components",
      ja: "部品一覧",
      fr: "Composants",
    },
  },
  {
    key: "changelog",
    labels: {
      zh: "更新日志",
      en: "Changelog",
      ja: "更新履歴",
      fr: "Nouveautés",
    },
  },
  {
    key: "save",
    isPrimary: true,
    labels: {
      zh: "保存更改",
      en: "Save changes",
      ja: "変更を保存",
      fr: "Enregistrer",
    },
  },
];

/**
 * Multilingual Text Morph Specimen:
 * Demonstrates arbitrary N-language (中文 / EN / 日本語 / FR) smooth width easing,
 * locked baselines, short blurred cross-fade, and staggered sibling wave timing.
 */
export function BilingualTextMorph({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
}: BilingualTextMorphProps) {
  const durationMs = params?.duration ?? 180;
  const blurPx = params?.blur ?? 2.5;
  const staggerMs = params?.stagger ?? 25;

  const [lang, setLang] = useState<SpecimenLocale>("zh");
  const [userTookControl, setUserTookControl] = useState(false);

  const reducedMotion = usePrefersReducedMotion();
  const runAutoDemo = playing && !reducedMotion && (!interactive || !userTookControl);
  const motionDuration = reducedMotion ? 0 : durationMs;
  const motionBlur = reducedMotion ? 0 : blurPx;
  const motionStagger = reducedMotion ? 0 : staggerMs;

  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) {
        setLang("zh");
      }
      return;
    }

    const intervalMs = Math.max(1800, 2100 + durationMs + staggerMs * 3);
    const id = window.setInterval(() => {
      setLang((prev) => {
        const idx = LOCALE_OPTIONS.findIndex((opt) => opt.id === prev);
        return LOCALE_OPTIONS[(idx + 1) % LOCALE_OPTIONS.length].id;
      });
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [runAutoDemo, interactive, durationMs, staggerMs]);

  useEffect(() => {
    if (!interactive) {
      setUserTookControl(false);
    }
  }, [interactive]);

  const handleSelectLocale = useCallback(
    (next: SpecimenLocale) => (e: React.MouseEvent) => {
      if (!interactive) return;
      e.stopPropagation();
      setUserTookControl(true);
      setLang(next);
    },
    [interactive]
  );

  const visibleSlots = compact ? TOOLBAR_SLOTS.slice(0, 3) : TOOLBAR_SLOTS;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={{
        padding: large ? "24px" : compact ? "10px" : "18px",
        background:
          "radial-gradient(ellipse at 50% 0%, #FBF9F5 0%, #F1EFE8 62%, #E7E4DA 100%)",
      }}
    >
      {/* Centered Miniature Surface Bar */}
      <div
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (interactive) e.stopPropagation();
        }}
        className={`flex flex-col items-center ${
          large ? "w-full max-w-[660px] gap-6" : compact ? "w-full gap-2" : "w-full max-w-[480px] gap-3.5"
        }`}
      >
        {/* Top Interactive Multi-Language Selector Pill */}
        <div
          role="group"
          aria-label="Select specimen language"
          data-testid="bilingual-specimen-toggle"
          className="inline-flex items-center rounded-full bg-black/[0.06] p-[3px]"
        >
          {LOCALE_OPTIONS.map((opt) => {
            const active = lang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!interactive}
                aria-pressed={active}
                data-locale-option={opt.id}
                onClick={handleSelectLocale(opt.id)}
                className={`rounded-full font-mono font-medium transition-all duration-180 ${
                  large
                    ? "px-3 py-1 text-[11.5px]"
                    : compact
                      ? "px-1.5 py-0.5 text-[7px]"
                      : "px-2.5 py-0.5 text-[9px]"
                } ${
                  interactive ? "cursor-pointer active:scale-[0.96]" : "pointer-events-none"
                } ${
                  active
                    ? "bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                    : "text-[#6F6C65] hover:text-[#181715]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Baseline-Locked Action Bar with Staggered Width-Eased Labels */}
        <div
          data-testid="bilingual-toolbar-preview"
          className={`flex items-baseline justify-center bg-white text-[#181715] ${
            large
              ? "rounded-[18px] px-5 py-3.5 gap-5"
              : compact
                ? "rounded-[10px] px-2.5 py-1.5 gap-2"
                : "rounded-[14px] px-3.5 py-2.5 gap-3"
          }`}
          style={{
            boxShadow:
              "0 0 0 0.5px rgba(0, 0, 0, 0.05), 0 8px 24px rgba(0, 0, 0, 0.05)",
          }}
        >
          {visibleSlots.map((slot, idx) => {
            const delayMs = idx * motionStagger;
            if (slot.isPrimary) {
              return (
                <span
                  key={slot.key}
                  className={`inline-flex shrink-0 items-baseline justify-center rounded-full bg-[#181715] font-medium text-[#FAF8F4] ${
                    large ? "px-3.5 py-1.5" : "px-2.5 py-1"
                  }`}
                >
                  <MorphLabel
                    labels={slot.labels}
                    lang={lang}
                    durationMs={motionDuration}
                    blurPx={motionBlur}
                    delayMs={delayMs}
                    className={
                      large
                        ? "text-[13px] leading-[1.35]"
                        : "text-[9.5px] leading-[1.35]"
                    }
                  />
                </span>
              );
            }

            return (
              <span
                key={slot.key}
                className={`inline-flex shrink-0 items-baseline font-medium ${
                  idx === 0 ? "text-[#181715]" : "text-[#6F6C65]"
                }`}
              >
                <MorphLabel
                  labels={slot.labels}
                  lang={lang}
                  durationMs={motionDuration}
                  blurPx={motionBlur}
                  delayMs={delayMs}
                  className={
                    large
                      ? "text-[13.5px] leading-[1.35]"
                      : compact
                        ? "text-[8px] leading-[1.35]"
                        : "text-[10.5px] leading-[1.35]"
                  }
                />
              </span>
            );
          })}
        </div>

        {/* Quiet stagger readout once the specimen can be tuned */}
        {large || interactive ? (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#7D7970] tabular-nums">
            <span>duration {durationMs}ms</span>
            <span>blur {blurPx}px</span>
            <span>stagger {staggerMs}ms</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
