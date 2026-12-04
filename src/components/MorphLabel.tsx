"use client";

import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";

const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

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
}: {
  labels?: Record<string, string>;
  zh?: string;
  en?: string;
  lang: string | Locale;
  durationMs?: number;
  blurPx?: number;
  delayMs?: number;
  easeWidth?: boolean;
  align?: "left" | "center";
  className?: string;
}) {
  const entries = useMemo<[string, string][]>(
    () => (labels ? Object.entries(labels) : [["zh", zh ?? ""], ["en", en ?? ""]]),
    [labels, zh, en]
  );
  const activeKey = labels ? (lang in labels ? lang : entries[0]?.[0] ?? "") : lang === "zh" || lang === "zh-CN" ? "zh" : "en";
  const activeIdx = Math.max(0, entries.findIndex(([k]) => k === activeKey));

  const measureRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const [widths, setWidths] = useState<Record<string, number> | null>(null);
  const labelsKey = entries.map(([k, v]) => `${k}:${v}`).join("|");

  useLayoutEffect(() => {
    if (!easeWidth) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      for (const [k] of entries) {
        const el = measureRefs.current[k];
        if (!el) return;
        // Read CSS layout width so ancestor FLIP scale transforms never skew measured slot widths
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
    return () => { cancelled = true; ro?.disconnect(); };
  }, [labelsKey, easeWidth, className, entries]);

  const targetW = easeWidth ? widths?.[activeKey] : undefined;
  const inactiveCls = align === "center" ? "absolute top-0 inset-x-0 text-center" : "absolute top-0 left-0";

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex shrink-0 items-baseline whitespace-nowrap motion-reduce:!transition-none ${align === "center" ? "justify-center" : ""} ${className}`}
      style={{ width: targetW !== undefined ? `${targetW}px` : undefined, transition: targetW !== undefined ? `width ${durationMs}ms ${EASING} ${delayMs}ms` : undefined }}
    >
      {easeWidth ? entries.map(([k, text]) => (
        <span key={`m-${k}`} ref={(n) => { measureRefs.current[k] = n; }} aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap">{text}</span>
      )) : null}
      {entries.map(([k, text], idx) => {
        const active = k === activeKey;
        return (
          <span
            key={k}
            aria-hidden={!active}
            className={`inline-block whitespace-nowrap motion-reduce:!transition-none ${active ? "relative" : inactiveCls}`}
            style={{
              pointerEvents: active ? "auto" : "none",
              opacity: active ? 1 : 0,
              filter: active ? "blur(0px)" : `blur(${blurPx}px)`,
              transform: active ? "translateY(0px)" : `translateY(${idx < activeIdx ? "-2px" : "2px"})`,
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
