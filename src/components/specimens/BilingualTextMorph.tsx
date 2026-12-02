"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MorphLabel } from "@/components/MorphLabel";

interface BilingualTextMorphProps {
  interactive?: boolean;
  large?: boolean;
  playing?: boolean;
  compact?: boolean;
  params?: Record<string, number>;
}

interface BilingualSlot {
  zh: string;
  en: string;
  isPrimary?: boolean;
}

const TOOLBAR_SLOTS: BilingualSlot[] = [
  { zh: "概览", en: "Overview" },
  { zh: "组件库", en: "Components" },
  { zh: "更新日志", en: "Changelog" },
  { zh: "保存更改", en: "Save changes", isPrimary: true },
];

/**
 * Bilingual Text Morph Specimen:
 * Demonstrates short, baseline-locked EN/ZH text transitions with eased width,
 * gentle micro-blur dissolve, and staggered sibling wave timing.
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

  const [lang, setLang] = useState<"zh" | "en">("zh");
  const [userTookControl, setUserTookControl] = useState(false);

  const runAutoDemo = playing && (!interactive || !userTookControl);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) {
        setLang("zh");
      }
      return;
    }

    const intervalMs = Math.max(1800, 2200 + durationMs + staggerMs * 3);
    const id = window.setInterval(() => {
      setLang((prev) => (prev === "zh" ? "en" : "zh"));
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [runAutoDemo, interactive, durationMs, staggerMs]);

  useEffect(() => {
    if (!interactive) {
      setUserTookControl(false);
    }
  }, [interactive]);

  const handleToggle = useCallback(
    (e?: React.MouseEvent | React.KeyboardEvent) => {
      if (!interactive) return;
      e?.stopPropagation();
      setUserTookControl(true);
      setLang((prev) => (prev === "zh" ? "en" : "zh"));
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
          large ? "w-full max-w-[600px] gap-6" : compact ? "w-full gap-2" : "w-full max-w-[440px] gap-3.5"
        }`}
      >
        {/* Top Interactive Locale Pill */}
        <button
          type="button"
          data-testid="bilingual-specimen-toggle"
          disabled={!interactive}
          aria-label="Toggle specimen language"
          onClick={handleToggle}
          className={`inline-flex items-center rounded-full bg-black/[0.06] p-[3px] transition-transform duration-150 ${
            interactive
              ? "cursor-pointer hover:bg-black/[0.09] active:scale-[0.96]"
              : "pointer-events-none"
          }`}
        >
          <span
            className={`rounded-full font-mono font-medium transition-all duration-180 ${
              large ? "px-3 py-1 text-[11.5px]" : compact ? "px-1.5 py-0.5 text-[7px]" : "px-2.5 py-0.5 text-[9.5px]"
            } ${
              lang === "zh"
                ? "bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                : "text-[#6F6C65]"
            }`}
          >
            中
          </span>
          <span
            className={`rounded-full font-mono font-medium transition-all duration-180 ${
              large ? "px-3 py-1 text-[11.5px]" : compact ? "px-1.5 py-0.5 text-[7px]" : "px-2.5 py-0.5 text-[9.5px]"
            } ${
              lang === "en"
                ? "bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                : "text-[#6F6C65]"
            }`}
          >
            EN
          </span>
        </button>

        {/* Baseline-Locked Action Bar with Staggered Width-Eased Labels */}
        <div
          data-testid="bilingual-toolbar-preview"
          className={`flex items-baseline justify-center bg-white text-[#181715] ${
            large
              ? "rounded-[18px] px-5 py-3.5 gap-5"
              : compact
                ? "rounded-[10px] px-2.5 py-1.5 gap-2"
                : "rounded-[14px] px-4 py-2.5 gap-3.5"
          }`}
          style={{
            boxShadow:
              "0 0 0 0.5px rgba(0, 0, 0, 0.05), 0 8px 24px rgba(0, 0, 0, 0.05)",
          }}
        >
          {visibleSlots.map((slot, idx) => {
            const delayMs = idx * staggerMs;
            if (slot.isPrimary) {
              return (
                <span
                  key={slot.en}
                  className={`inline-flex shrink-0 items-baseline justify-center rounded-full bg-[#181715] font-medium text-[#FAF8F4] ${
                    large ? "px-3.5 py-1.5" : "px-2.5 py-1"
                  }`}
                >
                  <MorphLabel
                    zh={slot.zh}
                    en={slot.en}
                    lang={lang}
                    durationMs={durationMs}
                    blurPx={blurPx}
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
                key={slot.en}
                className={`inline-flex shrink-0 items-baseline font-medium ${
                  idx === 0 ? "text-[#181715]" : "text-[#6F6C65]"
                }`}
              >
                <MorphLabel
                  zh={slot.zh}
                  en={slot.en}
                  lang={lang}
                  durationMs={durationMs}
                  blurPx={blurPx}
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

        {/* Quiet Stagger Telemetry (Large Mode Only) */}
        {large ? (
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
