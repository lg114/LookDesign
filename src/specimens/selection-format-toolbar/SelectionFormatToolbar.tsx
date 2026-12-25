"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type FormatKey = "bold" | "italic" | "strike" | "highlight";

export interface WordFormat {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  highlight: boolean;
}

export interface SelectionRange {
  start: number;
  end: number;
}

export interface SelectionFormatToolbarHandle {
  /** Programmatically select a word range (inclusive indices) without stealing focus. */
  previewSelect: (range: SelectionRange | null) => void;
  /** Toggle a format on the currently selected word range. */
  previewToggle: (key: FormatKey) => void;
  /** Reset all formats and clear selection. */
  reset: () => void;
}

export interface SelectionFormatToolbarProps {
  /** Editorial passage split into selectable word tokens. */
  text?: string;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TEXT =
  "Good interfaces stay quiet until you reach for them, then respond with immediate clarity.";

const EMPTY_FORMAT: WordFormat = {
  bold: false,
  italic: false,
  strike: false,
  highlight: false,
};

// 2nd-order spring tuning for toolbar pop & 2D flight between selections
const POS_K = 470;
const POS_DAMP = 2 * Math.sqrt(POS_K) * 0.8;
const VIS_K = 520;
const VIS_DAMP = 2 * Math.sqrt(VIS_K) * 0.78;

export const SelectionFormatToolbar = forwardRef<
  SelectionFormatToolbarHandle,
  SelectionFormatToolbarProps
>(function SelectionFormatToolbar(
  { text = DEFAULT_TEXT, disabled = false, className = "" },
  ref
) {
  const words = useMemo(() => text.trim().split(/\s+/), [text]);

  const [formats, setFormats] = useState<WordFormat[]>(() =>
    words.map(() => ({ ...EMPTY_FORMAT }))
  );
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lastApplied, setLastApplied] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);

  const dragAnchorRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const movedDuringDragRef = useRef(false);
  const selectionRef = useRef<SelectionRange | null>(null);
  const reducedRef = useRef(false);
  const targetAnchorRef = useRef<{
    x: number;
    y: number;
    caretX: number;
    placement: "above" | "below";
  } | null>(null);

  const springsRef = useRef({
    x: 0,
    vx: 0,
    y: 0,
    vy: 0,
    caretX: 0,
    vCaretX: 0,
    vis: 0,
    vVis: 0,
    snapped: false,
  });

  const wakeRef = useRef<() => void>(() => {});

  // Keep formats array length synced if `text` prop changes
  useEffect(() => {
    setFormats(words.map(() => ({ ...EMPTY_FORMAT })));
    setSelection(null);
  }, [words]);

  const computeAnchorForRange = useCallback((range: SelectionRange | null) => {
    const stage = stageRef.current;
    const bar = toolbarRef.current;
    if (!stage || !bar || !range) return null;

    const stageRect = stage.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) return null;

    const barRect = bar.getBoundingClientRect();
    const barW = barRect.width > 0 ? barRect.width : 176;
    const barH = barRect.height > 0 ? barRect.height : 34;

    const lo = Math.max(0, Math.min(range.start, range.end));
    const hi = Math.min(wordRefs.current.length - 1, Math.max(range.start, range.end));

    // Anchor above the top-most line of the selection
    let minTop = Infinity;
    const rects: DOMRect[] = [];
    for (let i = lo; i <= hi; i++) {
      const el = wordRefs.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0) continue;
      rects.push(r);
      if (r.top < minTop) minTop = r.top;
    }
    if (rects.length === 0) return null;

    let firstLineLeft = Infinity;
    let firstLineRight = -Infinity;
    let maxBottom = -Infinity;
    for (const r of rects) {
      if (r.bottom > maxBottom) maxBottom = r.bottom;
      if (Math.abs(r.top - minTop) <= 8) {
        if (r.left < firstLineLeft) firstLineLeft = r.left;
        if (r.right > firstLineRight) firstLineRight = r.right;
      }
    }

    const rawCenterX = (firstLineLeft + firstLineRight) / 2 - stageRect.left;
    const clampedX = Math.max(
      barW / 2 + 4,
      Math.min(stageRect.width - barW / 2 - 4, rawCenterX)
    );
    const caretMin = clampedX - barW / 2 + 13;
    const caretMax = clampedX + barW / 2 - 13;
    const caretX = Math.max(caretMin, Math.min(caretMax, rawCenterX));
    const spaceAbove = minTop - stageRect.top;
    const placement: "above" | "below" = spaceAbove >= barH + 10 ? "above" : "below";
    const y =
      placement === "above"
        ? Math.max(4, spaceAbove - barH - 10)
        : Math.min(stageRect.height - barH - 4, maxBottom - stageRect.top + 10);

    return { x: clampedX, y, caretX, placement };
  }, []);

  const applyFrame = useCallback(() => {
    const st = springsRef.current;
    const bar = toolbarRef.current;
    const caret = caretRef.current;
    const p = Math.max(0, Math.min(1.08, st.vis));
    const op = Math.max(0, Math.min(1, p));
    const placement = targetAnchorRef.current?.placement ?? "above";
    const liftY = (1 - p) * (placement === "above" ? 7 : -7);
    const scale = 0.9 + p * 0.1;

    if (bar) {
      bar.style.opacity = op.toFixed(3);
      bar.style.transform = `translate(${st.x.toFixed(2)}px, ${(st.y + liftY).toFixed(2)}px) translate(-50%, 0px) scale(${scale.toFixed(4)})`;
      bar.style.pointerEvents = op > 0.25 ? "auto" : "none";
    }
    if (caret) {
      const caretY = placement === "above" ? st.y + 30 : st.y - 3;
      caret.style.opacity = op.toFixed(3);
      caret.style.transform = `translate(${st.caretX.toFixed(2)}px, ${(caretY + liftY).toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
    }
  }, []);

  const snapVisual = useCallback(() => {
    const st = springsRef.current;
    const show = selectionRef.current !== null && !draggingRef.current;
    const anchor = targetAnchorRef.current;
    if (show && anchor) {
      st.x = anchor.x;
      st.vx = 0;
      st.y = anchor.y;
      st.vy = 0;
      st.caretX = anchor.caretX;
      st.vCaretX = 0;
      st.vis = 1;
      st.vVis = 0;
      st.snapped = true;
    } else {
      st.vis = 0;
      st.vVis = 0;
      st.snapped = false;
    }
    applyFrame();
  }, [applyFrame]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) snapVisual();
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapVisual]);

  // Re-anchor cleanly when container resizes (ignoring <= 0 under display:none)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      const r = stage.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      if (selectionRef.current) {
        const next = computeAnchorForRange(selectionRef.current);
        if (next) {
          targetAnchorRef.current = next;
          wakeRef.current();
        }
      }
    };
    const ro = new ResizeObserver(sync);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [computeAnchorForRange]);

  // Synchronize selection & target anchor in useLayoutEffect before paint
  useLayoutEffect(() => {
    selectionRef.current = selection;
    if (selection && !isDragging) {
      const next = computeAnchorForRange(selection);
      if (next) targetAnchorRef.current = next;
    }
    if (reducedRef.current) {
      snapVisual();
    } else {
      wakeRef.current();
    }
  }, [selection, isDragging, formats, computeAnchorForRange, snapVisual]);

  // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = springsRef.current;
      const show = selectionRef.current !== null && !draggingRef.current;
      const anchor = targetAnchorRef.current;

      if (reducedRef.current) {
        snapVisual();
        lastTs = 0;
        return;
      }

      const visTarget = show && anchor ? 1 : 0;
      st.vVis += ((visTarget - st.vis) * VIS_K - st.vVis * VIS_DAMP) * dt;
      st.vis += st.vVis * dt;

      const tx = anchor ? anchor.x : st.x;
      const ty = anchor ? anchor.y : st.y;
      const tc = anchor ? anchor.caretX : st.caretX;

      if (visTarget === 1 && !st.snapped) {
        st.x = tx;
        st.vx = 0;
        st.y = ty;
        st.vy = 0;
        st.caretX = tc;
        st.vCaretX = 0;
        st.snapped = true;
      } else if (anchor) {
        st.vx += ((tx - st.x) * POS_K - st.vx * POS_DAMP) * dt;
        st.x += st.vx * dt;
        st.vy += ((ty - st.y) * POS_K - st.vy * POS_DAMP) * dt;
        st.y += st.vy * dt;
        st.vCaretX += ((tc - st.caretX) * POS_K - st.vCaretX * POS_DAMP) * dt;
        st.caretX += st.vCaretX * dt;
      }

      if (visTarget === 0 && !draggingRef.current && st.vis <= 0.015 && Math.abs(st.vVis) < 0.04) {
        st.vis = 0;
        st.vVis = 0;
        st.snapped = false;
      }

      const settled =
        Math.abs(visTarget - st.vis) < 0.002 &&
        Math.abs(st.vVis) < 0.005 &&
        Math.abs(tx - st.x) < 0.05 &&
        Math.abs(st.vx) < 0.15 &&
        Math.abs(ty - st.y) < 0.05 &&
        Math.abs(st.vy) < 0.15 &&
        Math.abs(tc - st.caretX) < 0.05 &&
        Math.abs(st.vCaretX) < 0.15;

      if (settled) {
        st.vis = visTarget;
        st.vVis = 0;
        if (visTarget === 1 && anchor) {
          st.x = tx;
          st.vx = 0;
          st.y = ty;
          st.vy = 0;
          st.caretX = tc;
          st.vCaretX = 0;
        } else {
          st.snapped = false;
        }
      }

      applyFrame();
      if (!settled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyFrame, snapVisual]);

  // Resolve nearest word index from pointer coordinates (works smoothly across line wraps & spaces)
  const findNearestWordIndex = useCallback((clientX: number, clientY: number): number | null => {
    let bestIdx: number | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < wordRefs.current.length; i++) {
      const el = wordRefs.current[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0) continue;
      const dx = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0;
      const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
      // Strongly prefer words on the same horizontal line
      const score = dx + dy * 4.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, []);

  const activeFormats = useMemo<WordFormat>(() => {
    if (!selection) return EMPTY_FORMAT;
    const lo = Math.min(selection.start, selection.end);
    const hi = Math.max(selection.start, selection.end);
    let bold = true;
    let italic = true;
    let strike = true;
    let highlight = true;
    for (let i = lo; i <= hi; i++) {
      const f = formats[i];
      if (!f) continue;
      if (!f.bold) bold = false;
      if (!f.italic) italic = false;
      if (!f.strike) strike = false;
      if (!f.highlight) highlight = false;
    }
    return { bold, italic, strike, highlight };
  }, [selection, formats]);

  const applyFormatToggle = useCallback((key: FormatKey) => {
    const curSel = selectionRef.current;
    if (!curSel) return;
    const lo = Math.min(curSel.start, curSel.end);
    const hi = Math.max(curSel.start, curSel.end);

    setFormats((prev) => {
      let allOn = true;
      for (let i = lo; i <= hi; i++) {
        if (!prev[i]?.[key]) {
          allOn = false;
          break;
        }
      }
      const nextVal = !allOn;
      setLastApplied(`${nextVal ? "Applied" : "Removed"} ${key}`);
      return prev.map((f, idx) => (idx >= lo && idx <= hi ? { ...f, [key]: nextVal } : f));
    });
  }, []);

  // Dismiss selection on outside click + handle editor keyboard shortcuts
  useEffect(() => {
    if (!selection) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (stageRef.current && !stageRef.current.contains(e.target as Node)) {
        setSelection(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled || !selectionRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Escape") {
        setSelection(null);
        return;
      }
      if (e.metaKey || e.ctrlKey) {
        const k = e.key.toLowerCase();
        if (k === "b") {
          e.preventDefault();
          applyFormatToggle("bold");
        } else if (k === "i") {
          e.preventDefault();
          applyFormatToggle("italic");
        } else if (e.shiftKey && k === "x") {
          e.preventDefault();
          applyFormatToggle("strike");
        } else if (e.shiftKey && k === "h") {
          e.preventDefault();
          applyFormatToggle("highlight");
        }
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selection, disabled, applyFormatToggle]);

  const handleParagraphPointerDown = useCallback(
    (e: React.PointerEvent<HTMLParagraphElement>) => {
      if (disabled || e.button !== 0) return;
      const idx = findNearestWordIndex(e.clientX, e.clientY);
      if (idx === null) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      dragAnchorRef.current = idx;
      draggingRef.current = true;
      movedDuringDragRef.current = false;
      setIsDragging(true);
      setSelection({ start: idx, end: idx });
    },
    [disabled, findNearestWordIndex]
  );

  const handleParagraphPointerMove = useCallback(
    (e: React.PointerEvent<HTMLParagraphElement>) => {
      if (!draggingRef.current || dragAnchorRef.current === null) return;
      const idx = findNearestWordIndex(e.clientX, e.clientY);
      if (idx === null) return;
      if (idx !== dragAnchorRef.current) movedDuringDragRef.current = true;
      const anchor = dragAnchorRef.current;
      setSelection((prev) => {
        const lo = Math.min(anchor, idx);
        const hi = Math.max(anchor, idx);
        if (prev && prev.start === lo && prev.end === hi) return prev;
        return { start: lo, end: hi };
      });
    },
    [findNearestWordIndex]
  );

  const finishDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    dragAnchorRef.current = null;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      previewSelect: (range) => {
        draggingRef.current = false;
        setIsDragging(false);
        setSelection(range);
      },
      previewToggle: (key) => {
        applyFormatToggle(key);
      },
      reset: () => {
        draggingRef.current = false;
        setIsDragging(false);
        setSelection(null);
        setFormats(words.map(() => ({ ...EMPTY_FORMAT })));
      },
    }),
    [applyFormatToggle, words]
  );

  const selLo = selection ? Math.min(selection.start, selection.end) : -1;
  const selHi = selection ? Math.max(selection.start, selection.end) : -1;

  const toolbarButtons: Array<{
    key: FormatKey;
    label: string;
    shortcut: string;
    active: boolean;
    icon: React.ReactNode;
  }> = [
    {
      key: "bold",
      label: "Bold",
      shortcut: "⌘B",
      active: activeFormats.bold,
      icon: (
        <span className="text-[12.5px] leading-none font-bold tracking-[-0.02em]" aria-hidden="true">
          B
        </span>
      ),
    },
    {
      key: "italic",
      label: "Italic",
      shortcut: "⌘I",
      active: activeFormats.italic,
      icon: (
        <span className="font-serif text-[13.5px] leading-none italic" aria-hidden="true">
          I
        </span>
      ),
    },
    {
      key: "strike",
      label: "Strikethrough",
      shortcut: "⌘⇧X",
      active: activeFormats.strike,
      icon: (
        <span className="text-[12px] leading-none font-medium line-through" aria-hidden="true">
          S
        </span>
      ),
    },
    {
      key: "highlight",
      label: "Highlight",
      shortcut: "⌘⇧H",
      active: activeFormats.highlight,
      icon: (
        <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9.5 3.2 3.3 3.3-5.9 5.9H3.6V9.1l5.9-5.9Z" />
          <path d="M2.5 14h11" />
        </svg>
      ),
    },
  ];

  return (
    <div
      ref={stageRef}
      className={`relative flex h-full w-full max-w-[300px] items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {lastApplied}
      </span>

      {/* Independent caret anchored beneath the flying toolbar */}
      <span
        ref={caretRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0"
        style={{ opacity: 0 }}
      />

      {/* Single persistent floating formatting toolbar: flies 2D across selections without remounting */}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Text formatting"
        aria-hidden={!selection || isDragging}
        onPointerDown={(e) => {
          // Keep current selection alive while clicking toolbar controls
          e.stopPropagation();
        }}
        className="absolute top-0 left-0 z-20 flex h-[34px] items-center gap-[2px] rounded-[11px] bg-[#FFFFFF] px-1 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none"
        style={{ opacity: 0, pointerEvents: "none" }}
      >
        {toolbarButtons.map((btn) => (
          <button
            key={btn.key}
            type="button"
            tabIndex={selection && !isDragging ? 0 : -1}
            aria-label={`${btn.label} (${btn.shortcut})`}
            aria-pressed={btn.active}
            title={`${btn.label} (${btn.shortcut})`}
            onClick={() => applyFormatToggle(btn.key)}
            className={`inline-flex h-[26px] w-[28px] cursor-pointer items-center justify-center rounded-[7px] transition-[background-color,color,transform] duration-150 active:scale-[0.92] ${
              btn.active
                ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                : "text-[#575757] [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#B5B5B5] dark:[@media(hover:hover)]:hover:bg-white/[0.09] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            }`}
          >
            {btn.icon}
          </button>
        ))}
      </div>

      {/* Quiet 3-line editorial paragraph (drag across any words or double-click a word) */}
      <p
        onPointerDown={handleParagraphPointerDown}
        onPointerMove={handleParagraphPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="w-full cursor-text touch-none text-left text-[15.5px] leading-[1.7] font-normal tracking-[-0.015em] text-[#2B2B2B] dark:text-[#D4D4D4]"
      >
        {words.map((word, idx) => {
          const f = formats[idx] ?? EMPTY_FORMAT;
          const isSelected = idx >= selLo && idx <= selHi;
          const isPrevSelected = isSelected && idx - 1 >= selLo;
          const isNextSelected = isSelected && idx + 1 <= selHi;

          return (
            <React.Fragment key={`${word}-${idx}`}>
              <span
                ref={(el) => {
                  wordRefs.current[idx] = el;
                }}
                data-word-idx={idx}
                className={`relative inline px-[2px] py-[2px] transition-[color,background-color] duration-150 ${
                  isSelected
                    ? `bg-black/[0.1] dark:bg-white/[0.16] ${
                        isPrevSelected && isNextSelected
                          ? "rounded-none"
                          : isPrevSelected
                            ? "rounded-r-[4px]"
                            : isNextSelected
                              ? "rounded-l-[4px]"
                              : "rounded-[4px]"
                      }`
                    : "rounded-[4px]"
                } ${f.bold ? "font-semibold text-[#111111] dark:text-[#FFFFFF]" : ""} ${
                  f.italic ? "italic" : ""
                } ${
                  f.highlight
                    ? "text-[#141414] dark:text-[#FEF9C3]"
                    : ""
                }`}
              >
                {/* Animated warm highlighter ink sweep behind the text */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-[-1px] inset-y-0 z-0 origin-left rounded-[4px] bg-[#FDE047]/65 dark:bg-[#FACC15]/[0.22] ${
                    reducedMotion ? "" : "transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  }`}
                  style={{
                    transform: f.highlight ? "scaleX(1)" : "scaleX(0)",
                  }}
                />
                <span className="relative z-10">{word}</span>
                {/* Animated strikethrough rule */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute right-[1px] left-[1px] top-[53%] z-10 h-[1.5px] origin-left rounded-full bg-current opacity-75 ${
                    reducedMotion ? "" : "transition-transform duration-[210ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  }`}
                  style={{
                    transform: f.strike ? "scaleX(1)" : "scaleX(0)",
                  }}
                />
              </span>
              {idx < words.length - 1 ? (
                <span
                  className={
                    isSelected && isNextSelected
                      ? "bg-black/[0.1] py-[2px] dark:bg-white/[0.16]"
                      : ""
                  }
                >
                  {" "}
                </span>
              ) : null}
            </React.Fragment>
          );
        })}
      </p>
    </div>
  );
});
