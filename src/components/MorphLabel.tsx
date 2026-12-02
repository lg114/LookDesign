"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";

interface MorphLabelProps {
  zh: string;
  en: string;
  lang: "zh" | "en" | Locale;
  durationMs?: number;
  blurPx?: number;
  delayMs?: number;
  /** Measure and ease horizontal width between ZH & EN (for inline nav/buttons) */
  easeWidth?: boolean;
  /** Alignment of the outgoing inactive layer relative to the active box */
  align?: "left" | "center";
  className?: string;
}

const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Shared baseline-locked bilingual label:
 * - Pre-measures rendered ZH and EN widths via hidden spans when `easeWidth` is true
 * - Smoothly eases container width so sibling elements glide instead of snapping
 * - Keeps active span in flow (`relative`) and inactive span out of flow (`absolute`)
 *   so an inactive wide translation never stretches or shifts shorter active text
 * - Cross-fades with subtle micro-blur and <=2px micro drift, staggered by `delayMs`
 */
export function MorphLabel({
  zh,
  en,
  lang,
  durationMs = 180,
  blurPx = 2,
  delayMs = 0,
  easeWidth = true,
  align = "left",
  className = "",
}: MorphLabelProps) {
  const isZh = lang === "zh" || lang === "zh-CN";
  const zhRef = useRef<HTMLSpanElement | null>(null);
  const enRef = useRef<HTMLSpanElement | null>(null);
  const [widths, setWidths] = useState<{ zh: number; en: number } | null>(null);

  useLayoutEffect(() => {
    if (!easeWidth) return;
    const measure = () => {
      const zhW = zhRef.current?.getBoundingClientRect().width ?? 0;
      const enW = enRef.current?.getBoundingClientRect().width ?? 0;
      if (zhW > 0 && enW > 0) {
        setWidths({
          zh: Math.ceil(zhW),
          en: Math.ceil(enW),
        });
      }
    };
    measure();
    if (document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }
  }, [zh, en, easeWidth, className]);

  const targetWidth =
    easeWidth && widths ? (isZh ? widths.zh : widths.en) : undefined;
  const inactivePosCls =
    align === "center"
      ? "absolute top-0 inset-x-0 text-center"
      : "absolute top-0 left-0";

  return (
    <span
      className={`relative inline-flex shrink-0 items-baseline whitespace-nowrap motion-reduce:!transition-none ${
        align === "center" ? "justify-center" : ""
      } ${className}`}
      style={{
        width: targetWidth !== undefined ? `${targetWidth}px` : undefined,
        transition:
          targetWidth !== undefined
            ? `width ${durationMs}ms ${EASING} ${delayMs}ms`
            : undefined,
      }}
    >
      {easeWidth ? (
        <>
          <span
            ref={zhRef}
            aria-hidden="true"
            className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap"
          >
            {zh}
          </span>
          <span
            ref={enRef}
            aria-hidden="true"
            className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap"
          >
            {en}
          </span>
        </>
      ) : null}

      <span
        aria-hidden={!isZh}
        className={`inline-block whitespace-nowrap motion-reduce:!transition-none ${
          isZh ? "relative" : inactivePosCls
        }`}
        style={{
          pointerEvents: isZh ? "auto" : "none",
          opacity: isZh ? 1 : 0,
          filter: isZh ? "blur(0px)" : `blur(${blurPx}px)`,
          transform: isZh ? "translateY(0px)" : "translateY(-2px)",
          transition: `opacity ${durationMs}ms ${EASING} ${delayMs}ms, filter ${durationMs}ms ${EASING} ${delayMs}ms, transform ${durationMs}ms ${EASING} ${delayMs}ms`,
        }}
      >
        {zh}
      </span>

      <span
        aria-hidden={isZh}
        className={`inline-block whitespace-nowrap motion-reduce:!transition-none ${
          !isZh ? "relative" : inactivePosCls
        }`}
        style={{
          pointerEvents: !isZh ? "auto" : "none",
          opacity: !isZh ? 1 : 0,
          filter: !isZh ? "blur(0px)" : `blur(${blurPx}px)`,
          transform: !isZh ? "translateY(0px)" : "translateY(2px)",
          transition: `opacity ${durationMs}ms ${EASING} ${delayMs}ms, filter ${durationMs}ms ${EASING} ${delayMs}ms, transform ${durationMs}ms ${EASING} ${delayMs}ms`,
        }}
      >
        {en}
      </span>
    </span>
  );
}
