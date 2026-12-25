"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface FootnoteItem {
  id: string;
  number: string;
  title: string;
  body: string;
  source: string;
  /** Maximum card width in pixels so different footnotes visibly morph geometry. */
  maxWidth: number;
}

export interface InlineFootnotePeekHandle {
  /** Programmatically preview hovering/opening a footnote index (0 | 1 | null) without stealing focus. */
  previewIndex: (index: number | null) => void;
  /** Reset back to quiet resting prose. */
  reset: () => void;
}

export interface InlineFootnotePeekProps {
  /** Two footnotes paired with the inline prose citations. */
  footnotes?: [FootnoteItem, FootnoteItem];
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_FOOTNOTES: [FootnoteItem, FootnoteItem] = [
  {
    id: "mass",
    number: "01",
    title: "Spring Dynamics",
    body: "Second-order velocity preserves natural momentum across rapid reversals.",
    source: "Fluid Interfaces · 2018",
    maxWidth: 234,
  },
  {
    id: "interruptible",
    number: "02",
    title: "Interruptible State",
    body: "Re-targeting mid-flight avoids abrupt snaps and keeps gestures alive.",
    source: "Motion Spec · § 3.2",
    maxWidth: 214,
  },
];

// 2nd-order spring tuning (2D flight + adaptive card geometry + crisp pop)
const FLIGHT_K = 440;
const FLIGHT_DAMP = 2 * Math.sqrt(FLIGHT_K) * 0.8;
const VIS_K = 500;
const VIS_DAMP = 2 * Math.sqrt(VIS_K) * 0.78;

export const InlineFootnotePeek = forwardRef<
  InlineFootnotePeekHandle,
  InlineFootnotePeekProps
>(function InlineFootnotePeek(
  { footnotes = DEFAULT_FOOTNOTES, disabled = false, className = "" },
  ref
) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [displayedIdx, setDisplayedIdx] = useState<number>(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeIdx = hoveredIdx ?? pinnedIdx;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([null, null]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const probeRefs = useRef<Array<HTMLDivElement | null>>([null, null]);

  const activeIdxRef = useRef<number | null>(activeIdx);
  const prevIdxRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const targetRef = useRef<{
    x: number;
    y: number;
    w: number;
    h: number;
    caretX: number;
    placement: "above" | "below";
  } | null>(null);

  const springsRef = useRef({
    x: 0,
    vx: 0,
    y: 0,
    vy: 0,
    w: 224,
    vw: 0,
    h: 88,
    vh: 0,
    caretX: 0,
    vCaretX: 0,
    vis: 0,
    vVis: 0,
    snapped: false,
  });

  const wakeRef = useRef<() => void>(() => {});

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  const computeTarget = useCallback((idx: number | null) => {
    const stage = stageRef.current;
    if (!stage || idx === null) return null;
    const trigger = triggerRefs.current[idx];
    const probe = probeRefs.current[idx];
    if (!trigger || !probe) return null;

    const sr = stage.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    const pr = probe.getBoundingClientRect();
    if (sr.width <= 0 || tr.width <= 0 || pr.width <= 0 || pr.height <= 0) return null;

    const w = Math.min(Math.ceil(pr.width), Math.max(160, sr.width - 8));
    const h = Math.ceil(pr.height);
    const rawCenterX = tr.left + tr.width / 2 - sr.left;
    const x = Math.max(w / 2 + 4, Math.min(sr.width - w / 2 - 4, rawCenterX));
    const caretMin = x - w / 2 + 16;
    const caretMax = x + w / 2 - 16;
    const caretX = Math.max(caretMin, Math.min(caretMax, rawCenterX));
    const spaceAbove = tr.top - sr.top;
    const placement: "above" | "below" = spaceAbove >= h + 12 ? "above" : "below";
    const y =
      placement === "above"
        ? Math.max(4, spaceAbove - h - 10)
        : Math.min(sr.height - h - 4, tr.bottom - sr.top + 10);

    return { x, y, w, h, caretX, placement };
  }, []);

  const applyFrame = useCallback(() => {
    const st = springsRef.current;
    const card = cardRef.current;
    const caret = caretRef.current;
    const p = Math.max(0, Math.min(1.08, st.vis));
    const op = Math.max(0, Math.min(1, p));
    const placement = targetRef.current?.placement ?? "above";
    const liftY = (1 - p) * (placement === "above" ? 7 : -7);
    const scale = 0.92 + p * 0.08;

    if (card) {
      card.style.opacity = op.toFixed(3);
      card.style.width = `${Math.max(120, st.w).toFixed(2)}px`;
      card.style.height = `${Math.max(48, st.h).toFixed(2)}px`;
      card.style.transform = `translate(${st.x.toFixed(2)}px, ${(st.y + liftY).toFixed(2)}px) translate(-50%, 0px) scale(${scale.toFixed(4)})`;
      card.style.pointerEvents = op > 0.25 ? "auto" : "none";
    }
    if (caret) {
      const caretY = placement === "above" ? st.y + st.h - 4 : st.y - 3;
      caret.style.opacity = op.toFixed(3);
      caret.style.transform = `translate(${st.caretX.toFixed(2)}px, ${(caretY + liftY).toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
    }
  }, []);

  const snapVisual = useCallback(() => {
    const st = springsRef.current;
    const idx = activeIdxRef.current;
    const t = computeTarget(idx);
    if (idx !== null && t) {
      targetRef.current = t;
      st.x = t.x;
      st.vx = 0;
      st.y = t.y;
      st.vy = 0;
      st.w = t.w;
      st.vw = 0;
      st.h = t.h;
      st.vh = 0;
      st.caretX = t.caretX;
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
  }, [computeTarget, applyFrame]);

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

  // Re-measure cleanly on resize (ignoring <= 0 under display:none)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stage.getBoundingClientRect().width <= 0) return;
      if (activeIdxRef.current !== null) {
        const next = computeTarget(activeIdxRef.current);
        if (next) {
          targetRef.current = next;
          wakeRef.current();
        }
      }
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [computeTarget]);

  // Sync activeIdxRef + direction + target geometry in useLayoutEffect before paint
  useLayoutEffect(() => {
    activeIdxRef.current = activeIdx;
    if (activeIdx !== null) {
      if (prevIdxRef.current !== null && prevIdxRef.current !== activeIdx) {
        setSlideDir(activeIdx > prevIdxRef.current ? 1 : -1);
      }
      prevIdxRef.current = activeIdx;
      setDisplayedIdx(activeIdx);
      const next = computeTarget(activeIdx);
      if (next) targetRef.current = next;
    } else {
      prevIdxRef.current = null;
    }

    if (reducedRef.current) {
      snapVisual();
    } else {
      wakeRef.current();
    }
  }, [activeIdx, computeTarget, snapVisual]);

  // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = springsRef.current;
      const idx = activeIdxRef.current;
      const t = targetRef.current;

      if (reducedRef.current) {
        snapVisual();
        lastTs = 0;
        return;
      }

      const visTarget = idx !== null && t ? 1 : 0;
      st.vVis += ((visTarget - st.vis) * VIS_K - st.vVis * VIS_DAMP) * dt;
      st.vis += st.vVis * dt;

      const tx = t ? t.x : st.x;
      const ty = t ? t.y : st.y;
      const tw = t ? t.w : st.w;
      const th = t ? t.h : st.h;
      const tc = t ? t.caretX : st.caretX;

      if (visTarget === 1 && !st.snapped) {
        st.x = tx;
        st.vx = 0;
        st.y = ty;
        st.vy = 0;
        st.w = tw;
        st.vw = 0;
        st.h = th;
        st.vh = 0;
        st.caretX = tc;
        st.vCaretX = 0;
        st.snapped = true;
      } else if (t) {
        st.vx += ((tx - st.x) * FLIGHT_K - st.vx * FLIGHT_DAMP) * dt;
        st.x += st.vx * dt;
        st.vy += ((ty - st.y) * FLIGHT_K - st.vy * FLIGHT_DAMP) * dt;
        st.y += st.vy * dt;
        st.vw += ((tw - st.w) * FLIGHT_K - st.vw * FLIGHT_DAMP) * dt;
        st.w += st.vw * dt;
        st.vh += ((th - st.h) * FLIGHT_K - st.vh * FLIGHT_DAMP) * dt;
        st.h += st.vh * dt;
        st.vCaretX += ((tc - st.caretX) * FLIGHT_K - st.vCaretX * FLIGHT_DAMP) * dt;
        st.caretX += st.vCaretX * dt;
      }

      if (visTarget === 0 && st.vis <= 0.015 && Math.abs(st.vVis) < 0.04) {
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
        Math.abs(tw - st.w) < 0.08 &&
        Math.abs(st.vw) < 0.2 &&
        Math.abs(th - st.h) < 0.08 &&
        Math.abs(st.vh) < 0.2 &&
        Math.abs(tc - st.caretX) < 0.05 &&
        Math.abs(st.vCaretX) < 0.15;

      if (settled) {
        st.vis = visTarget;
        st.vVis = 0;
        if (visTarget === 1 && t) {
          st.x = tx;
          st.vx = 0;
          st.y = ty;
          st.vy = 0;
          st.w = tw;
          st.vw = 0;
          st.h = th;
          st.vh = 0;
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

  // Dismiss pinned footnote on outside click or Escape
  useEffect(() => {
    if (pinnedIdx === null) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (stageRef.current && !stageRef.current.contains(e.target as Node)) {
        setPinnedIdx(null);
        setHoveredIdx(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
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
        setPinnedIdx(null);
        setHoveredIdx(null);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pinnedIdx]);

  const scheduleHoverClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setHoveredIdx(null);
    }, 140);
  }, [clearCloseTimer]);

  const openHover = useCallback(
    (idx: number) => {
      if (disabled) return;
      clearCloseTimer();
      setHoveredIdx(idx);
    },
    [disabled, clearCloseTimer]
  );

  useImperativeHandle(
    ref,
    () => ({
      previewIndex: (index) => {
        clearCloseTimer();
        setPinnedIdx(null);
        if (index === null) setHoveredIdx(null);
        else setHoveredIdx(Math.max(0, Math.min(footnotes.length - 1, index)));
      },
      reset: () => {
        clearCloseTimer();
        setPinnedIdx(null);
        setHoveredIdx(null);
      },
    }),
    [clearCloseTimer, footnotes.length]
  );

  const renderCardContent = (note: FootnoteItem) => (
    <div className="flex flex-col gap-1 px-3 py-2.5 text-left">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] leading-none font-medium text-[#737373] tabular-nums dark:text-[#8A8A8A]">
          {note.number}
        </span>
        <span className="text-[11.5px] leading-none font-semibold tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">
          {note.title}
        </span>
      </div>
      <p className="text-[11.5px] leading-[1.45] font-normal text-[#4A4A4A] dark:text-[#BDBDBD]">
        {note.body}
      </p>
      <div className="pt-0.5 text-[10px] leading-none font-medium text-[#767676] dark:text-[#787878]">
        {note.source}
      </div>
    </div>
  );

  const renderRefButton = (idx: 0 | 1) => {
    const note = footnotes[idx];
    const isActive = activeIdx === idx;
    return (
      <button
        ref={(el) => {
          triggerRefs.current[idx] = el;
        }}
        type="button"
        disabled={disabled}
        aria-label={`Footnote ${idx + 1}: ${note.title}`}
        aria-expanded={isActive}
        aria-pressed={pinnedIdx === idx}
        onPointerEnter={(e) => {
          if (e.pointerType === "touch") return;
          openHover(idx);
        }}
        onPointerLeave={scheduleHoverClose}
        onFocus={() => openHover(idx)}
        onBlur={(e) => {
          if (!stageRef.current?.contains(e.relatedTarget as Node | null)) {
            setHoveredIdx(null);
          }
        }}
        onClick={() => {
          if (disabled) return;
          clearCloseTimer();
          setPinnedIdx((prev) => (prev === idx ? null : idx));
          setHoveredIdx(null);
        }}
        className={`relative -top-[5px] mr-[1px] ml-[3px] inline-flex h-[16px] w-[16px] cursor-pointer items-center justify-center rounded-full align-baseline text-[9.5px] leading-none font-semibold tabular-nums transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.88] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
          isActive
            ? "scale-[1.12] bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
            : "bg-black/[0.075] text-[#575757] [@media(hover:hover)]:hover:bg-black/[0.13] [@media(hover:hover)]:hover:text-[#141414] dark:bg-white/[0.11] dark:text-[#BDBDBD] dark:[@media(hover:hover)]:hover:bg-white/[0.18] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
        }`}
      >
        {idx + 1}
      </button>
    );
  };

  const renderCitedPhrase = (idx: 0 | 1, label: string) => {
    const isActive = activeIdx === idx;
    return (
      <span
        onPointerEnter={(e) => {
          if (e.pointerType === "touch") return;
          openHover(idx);
        }}
        onPointerLeave={scheduleHoverClose}
        className={`relative inline transition-colors duration-150 ${
          isActive ? "text-[#111111] dark:text-[#FFFFFF]" : ""
        }`}
      >
        {label}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute right-0 -bottom-[1px] left-0 h-[1px] origin-left bg-[#141414]/45 dark:bg-[#FAFAFA]/45 ${
            reducedMotion ? "" : "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          }`}
          style={{ transform: isActive ? "scaleX(1)" : "scaleX(0)" }}
        />
      </span>
    );
  };

  const activeNote = footnotes[displayedIdx] ?? footnotes[0];

  return (
    <div
      ref={stageRef}
      className={`relative flex h-full w-full max-w-[306px] items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {activeIdx !== null ? `${footnotes[activeIdx].title}: ${footnotes[activeIdx].body}` : ""}
      </span>

      {/* Invisible intrinsic size probes for smooth adaptive width & height spring */}
      {footnotes.map((note, idx) => (
        <div
          key={`probe-${note.id}`}
          ref={(el) => {
            probeRefs.current[idx] = el;
          }}
          aria-hidden="true"
          style={{ width: `${note.maxWidth}px` }}
          className="pointer-events-none invisible absolute top-0 left-0"
        >
          {renderCardContent(note)}
        </div>
      ))}

      {/* Independent caret anchored beneath the flying footnote card */}
      <span
        ref={caretRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#222222] dark:ring-0"
        style={{ opacity: 0 }}
      />

      {/* Single persistent floating footnote card: flies 2D & morphs (width, height) between notes */}
      <div
        ref={cardRef}
        role="tooltip"
        aria-hidden={activeIdx === null}
        onPointerEnter={clearCloseTimer}
        onPointerLeave={scheduleHoverClose}
        className="absolute top-0 left-0 z-20 overflow-hidden rounded-[13px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)] dark:bg-[#222222] dark:ring-0 dark:shadow-none"
        style={{ opacity: 0, pointerEvents: "none" }}
      >
        <div
          key={activeNote.id}
          style={
            reducedMotion
              ? { width: `${activeNote.maxWidth}px` }
              : {
                  width: `${activeNote.maxWidth}px`,
                  animation: `ld-fn-slide-${slideDir > 0 ? "r" : "l"} 175ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                }
          }
        >
          {renderCardContent(activeNote)}
        </div>
      </div>

      {/* Quiet 3-line editorial prose */}
      <p className="w-full text-left text-[15px] leading-[1.72] font-normal tracking-[-0.015em] text-[#2C2C2C] dark:text-[#D4D4D4]">
        Good motion obeys {renderCitedPhrase(0, "physical mass")}
        {renderRefButton(0)} rather than fixed curves, letting every interaction{" "}
        {renderCitedPhrase(1, "stay interruptible")}
        {renderRefButton(1)} from the first frame.
      </p>

      <style>{`
        @keyframes ld-fn-slide-r {
          from { opacity: 0; transform: translate(6px, 0px); }
          to { opacity: 1; transform: translate(0px, 0px); }
        }
        @keyframes ld-fn-slide-l {
          from { opacity: 0; transform: translate(-6px, 0px); }
          to { opacity: 1; transform: translate(0px, 0px); }
        }
      `}</style>
    </div>
  );
});
