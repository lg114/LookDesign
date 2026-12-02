"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";

interface MorphLabelProps {
  /** Multi-language text dictionary supporting any number of locales */
  labels?: Record<string, string>;
  /** Convenience shorthand for 2-language (ZH/EN) UI strings */
  zh?: string;
  en?: string;
  lang: string | Locale;
  durationMs?: number;
  blurPx?: number;
  delayMs?: number;
  /** Measure and ease horizontal width across languages (for inline nav/buttons) */
  easeWidth?: boolean;
  /** Alignment of outgoing inactive layers relative to the active box */
  align?: "left" | "center";
  className?: string;
}

const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Shared baseline-locked multi-language label:
 * - Pre-measures rendered widths across any N languages via hidden spans when `easeWidth` is true
 * - Smoothly eases container width so sibling elements glide instead of snapping
 * - Keeps only the active language span in flow (`relative`) and inactive spans out of flow (`absolute`)
 *   so wider inactive translations never stretch or offset shorter active labels
 * - Cross-fades with subtle micro-blur and <=2px micro drift, staggered by `delayMs`
 */
export function MorphLabel({
  labels,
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
  const entries = useMemo<[string, string][]>(() => {
    if (labels) return Object.entries(labels);
    return [
      ["zh", zh ?? ""],
      ["en", en ?? ""],
    ];
  }, [labels, zh, en]);

  const activeKey = labels
    ? lang in labels
      ? lang
      : (entries[0]?.[0] ?? "")
    : lang === "zh" || lang === "zh-CN"
      ? "zh"
      : "en";

  const activeIdx = Math.max(
    0,
    entries.findIndex(([k]) => k === activeKey)
  );

  const measureRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [widths, setWidths] = useState<Record<string, number> | null>(null);

  const labelsKey = entries.map(([k, v]) => `${k}:${v}`).join("|");

  useLayoutEffect(() => {
    if (!easeWidth) return;
    const measure = () => {
      const next: Record<string, number> = {};
      let valid = true;
      for (const [key] of entries) {
        const w = measureRefs.current[key]?.getBoundingClientRect().width ?? 0;
        if (w <= 0) {
          valid = false;
        } else {
          next[key] = Math.ceil(w);
        }
      }
      if (valid && Object.keys(next).length > 0) {
        setWidths(next);
      }
    };
    measure();
    if (document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }
  }, [labelsKey, easeWidth, className, entries]);

  const targetWidth =
    easeWidth && widths && widths[activeKey] !== undefined
      ? widths[activeKey]
      : undefined;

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
      {easeWidth
        ? entries.map(([key, text]) => (
            <span
              key={`measure-${key}`}
              ref={(node) => {
                measureRefs.current[key] = node;
              }}
              aria-hidden="true"
              className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap"
            >
              {text}
            </span>
          ))
        : null}

      {entries.map(([key, text], idx) => {
        const isActive = key === activeKey;
        const exitShift = idx < activeIdx ? "-2px" : "2px";
        return (
          <span
            key={key}
            aria-hidden={!isActive}
            className={`inline-block whitespace-nowrap motion-reduce:!transition-none ${
              isActive ? "relative" : inactivePosCls
            }`}
            style={{
              pointerEvents: isActive ? "auto" : "none",
              opacity: isActive ? 1 : 0,
              filter: isActive ? "blur(0px)" : `blur(${blurPx}px)`,
              transform: isActive ? "translateY(0px)" : `translateY(${exitShift})`,
              transition: `opacity ${durationMs}ms ${EASING} ${delayMs}ms, filter ${durationMs}ms ${EASING} ${delayMs}ms, transform ${durationMs}ms ${EASING} ${delayMs}ms`,
            }}
          >
            {text}
          </span>
        );
      })}
    </span>
  );
}
