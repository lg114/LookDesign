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

export interface MiddleEllipsisRevealHandle {
  /** Programmatically unzip or zip back the middle characters without stealing focus. */
  previewExpanded: (expanded: boolean) => void;
  /** Programmatically flash the copied checkmark feedback. */
  previewCopied: () => void;
  /** Reset back to resting collapsed state. */
  reset: () => void;
}

export interface MiddleEllipsisRevealProps {
  /** Full filename or identifier string (default `"lookdesign-motion-spec-v4.fig"`). */
  value?: string;
  /** Number of visible leading characters when collapsed (default `10`). */
  headChars?: number;
  /** Number of visible trailing characters when collapsed (default `6`). */
  tailChars?: number;
  /** Called after copying the full value on click. */
  onCopy?: (value: string) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

const DEFAULT_VALUE = "lookdesign-motion-spec-v4.fig";

// 2nd-order spring tuning (symmetric zipper unfold + subtle click recoil)
const ZIP_K = 340;
const ZIP_DAMP = 2 * Math.sqrt(ZIP_K) * 0.78;
const SCALE_K = 520;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.66;

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.readOnly = true;
    ta.style.cssText = "position:fixed;inset:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const MiddleEllipsisReveal = forwardRef<
  MiddleEllipsisRevealHandle,
  MiddleEllipsisRevealProps
>(function MiddleEllipsisReveal(
  {
    value = DEFAULT_VALUE,
    headChars = 10,
    tailChars = 6,
    onCopy,
    disabled = false,
    className = "",
  },
  ref
) {
  const parts = useMemo(() => {
    const canTruncate = value.length > headChars + tailChars + 2;
    if (!canTruncate) {
      return { head: value, middle: "", tailStem: "", tailExt: "", canTruncate: false };
    }
    const head = value.slice(0, headChars);
    const middle = value.slice(headChars, value.length - tailChars);
    const tail = value.slice(value.length - tailChars);
    const dotIdx = tail.lastIndexOf(".");
    const tailStem = dotIdx > 0 ? tail.slice(0, dotIdx) : tail;
    const tailExt = dotIdx > 0 ? tail.slice(dotIdx) : "";
    return { head, middle, tailStem, tailExt, canTruncate: true };
  }, [value, headChars, tailChars]);

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const isExpanded = parts.canTruncate && (hovered || pinned || copied);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const ellipsisSlotRef = useRef<HTMLSpanElement | null>(null);
  const middleSlotRef = useRef<HTMLSpanElement | null>(null);
  const middleInnerRef = useRef<HTMLSpanElement | null>(null);
  const ellipsisProbeRef = useRef<HTMLSpanElement | null>(null);
  const middleProbeRef = useRef<HTMLSpanElement | null>(null);

  const expandedRef = useRef(isExpanded);
  const reducedRef = useRef(false);
  const ellipsisWRef = useRef(24);
  const middleWRef = useRef(98);
  const copyTimerRef = useRef<number | null>(null);

  const physRef = useRef({
    p: 0,
    vp: 0,
    s: 1,
    vs: 0,
  });

  const wakeRef = useRef<() => void>(() => {});

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCopyTimer, [clearCopyTimer]);

  const measureProbes = useCallback(() => {
    const eEl = ellipsisProbeRef.current;
    if (eEl) {
      const w = eEl.getBoundingClientRect().width;
      if (w > 0) ellipsisWRef.current = Math.ceil(w);
    }
    const mEl = middleProbeRef.current;
    if (mEl) {
      const w = mEl.getBoundingClientRect().width;
      if (w > 0) middleWRef.current = Math.ceil(w + 0.5);
    }
  }, []);

  const applyFrame = useCallback(() => {
    const st = physRef.current;
    const p = Math.max(0, Math.min(1.06, st.p));
    const clamped = Math.max(0, Math.min(1, p));

    // Ellipsis slot shrinks cleanly to 0px while middle text expands from 0px
    const eSlot = ellipsisSlotRef.current;
    if (eSlot) {
      const ep = Math.max(0, 1 - clamped * 1.35);
      const ew = Math.max(0, ellipsisWRef.current * (1 - clamped));
      eSlot.style.width = `${ew.toFixed(2)}px`;
      eSlot.style.opacity = ep.toFixed(3);
      eSlot.style.transform =
        ep > 0.995 ? "none" : `scale(${(0.72 + ep * 0.28).toFixed(4)})`;
    }

    const mSlot = middleSlotRef.current;
    if (mSlot) {
      const mw = Math.max(0, middleWRef.current * p);
      mSlot.style.width = `${mw.toFixed(2)}px`;
    }

    const mInner = middleInnerRef.current;
    if (mInner) {
      const mp = Math.max(0, Math.min(1, (clamped - 0.14) / 0.72));
      mInner.style.opacity = mp.toFixed(3);
      mInner.style.transform =
        mp > 0.995 ? "none" : `scale(${(0.92 + mp * 0.08).toFixed(4)})`;
    }

    const btn = buttonRef.current;
    if (btn) {
      btn.style.transform =
        Math.abs(st.s - 1) < 0.0006 ? "none" : `scale(${st.s.toFixed(4)})`;
    }
  }, []);

  const snapAll = useCallback(() => {
    measureProbes();
    const target = expandedRef.current ? 1 : 0;
    physRef.current.p = target;
    physRef.current.vp = 0;
    physRef.current.s = 1;
    physRef.current.vs = 0;
    applyFrame();
  }, [measureProbes, applyFrame]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      if (mq.matches) snapAll();
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapAll]);

  // Re-measure when fonts finish loading or container resizes (ignoring <= 0 under display:none)
  useEffect(() => {
    const node = rootRef.current;
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) {
        measureProbes();
        applyFrame();
      }
    });
    if (!node || typeof ResizeObserver === "undefined") {
      return () => {
        active = false;
      };
    }
    const ro = new ResizeObserver(() => {
      if (node.getBoundingClientRect().width <= 0) return;
      measureProbes();
      applyFrame();
    });
    ro.observe(node);
    return () => {
      active = false;
      ro.disconnect();
    };
  }, [measureProbes, applyFrame]);

  useLayoutEffect(() => {
    expandedRef.current = isExpanded;
    measureProbes();
    if (reducedRef.current) snapAll();
    else wakeRef.current();
  }, [isExpanded, value, measureProbes, snapAll]);

  useLayoutEffect(() => {
    snapAll();
  }, [snapAll]);

  // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = physRef.current;
      const targetP = expandedRef.current ? 1 : 0;

      if (reducedRef.current) {
        snapAll();
        lastTs = 0;
        return;
      }

      st.vp += ((targetP - st.p) * ZIP_K - st.vp * ZIP_DAMP) * dt;
      st.p += st.vp * dt;

      st.vs += ((1 - st.s) * SCALE_K - st.vs * SCALE_DAMP) * dt;
      st.s += st.vs * dt;

      const settled =
        Math.abs(targetP - st.p) < 0.0018 &&
        Math.abs(st.vp) < 0.005 &&
        Math.abs(1 - st.s) < 0.0008 &&
        Math.abs(st.vs) < 0.005;

      if (settled) {
        st.p = targetP;
        st.vp = 0;
        st.s = 1;
        st.vs = 0;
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
  }, [applyFrame, snapAll]);

  // Dismiss touch-pinned expansion when tapping outside
  useEffect(() => {
    if (!pinned) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [pinned]);

  const flashCopied = useCallback(() => {
    setCopied(true);
    setStatusMsg(`Copied ${value}`);
    clearCopyTimer();
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1350);
  }, [value, clearCopyTimer]);

  const handleClick = useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      const isTouch = (e.nativeEvent as PointerEvent).pointerType === "touch";
      if (isTouch && !pinned) {
        setPinned(true);
        return;
      }
      if (!reducedRef.current) {
        physRef.current.s = 0.96;
        physRef.current.vs = -1.2;
        wakeRef.current();
      }
      await copyToClipboard(value);
      onCopy?.(value);
      flashCopied();
    },
    [disabled, pinned, value, onCopy, flashCopied]
  );

  useImperativeHandle(
    ref,
    () => ({
      previewExpanded: (next) => {
        setPinned(false);
        setHovered(next);
      },
      previewCopied: () => {
        if (!reducedRef.current) {
          physRef.current.s = 0.965;
          physRef.current.vs = -0.9;
          wakeRef.current();
        }
        flashCopied();
      },
      reset: () => {
        clearCopyTimer();
        setCopied(false);
        setPinned(false);
        setHovered(false);
      },
    }),
    [clearCopyTimer, flashCopied]
  );

  return (
    <div
      ref={rootRef}
      className={`relative flex w-full items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {statusMsg}
      </span>

      {/* Invisible intrinsic-width probes for smooth center-zipper springs */}
      <div
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center font-mono text-[12.5px] leading-none tracking-[-0.015em] whitespace-nowrap"
      >
        <span ref={ellipsisProbeRef} className="inline-flex items-center px-[3px]">
          <span className="inline-flex h-[18px] items-center rounded-[5px] px-[5px] text-[11px] font-medium">
            ···
          </span>
        </span>
        <span ref={middleProbeRef} className="inline-block">
          {parts.middle}
        </span>
      </div>

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-expanded={isExpanded}
        aria-label={copied ? `Copied ${value}` : `${value} — click to copy`}
        onPointerEnter={(e) => {
          if (disabled || e.pointerType === "touch") return;
          setHovered(true);
        }}
        onPointerLeave={() => {
          if (disabled) return;
          setHovered(false);
        }}
        onFocus={() => {
          if (!disabled) setHovered(true);
        }}
        onBlur={() => setHovered(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setPinned(false);
            setHovered(false);
            e.currentTarget.blur();
          }
        }}
        onClick={(e) => void handleClick(e)}
        className={`group/file relative inline-flex h-[38px] max-w-full cursor-pointer items-center gap-2 overflow-hidden rounded-[12px] px-3.5 font-mono text-[12.5px] leading-none tracking-[-0.015em] whitespace-nowrap transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
          isExpanded
            ? "bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.07)] dark:bg-[#242424] dark:ring-white/[0.09] dark:shadow-none"
            : "bg-[#F3F3F3] ring-1 ring-inset ring-black/[0.06] dark:bg-[#1D1D1D] dark:ring-white/[0.05]"
        }`}
      >
        {/* Leading file icon smoothly swaps to green check on copy */}
        <span className="relative inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`absolute h-[14px] w-[14px] text-[#737373] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8A8A8A] ${
              copied ? "scale-50 opacity-0" : "scale-100 opacity-100"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.2 2H4.6A1.3 1.3 0 0 0 3.3 3.3v9.4A1.3 1.3 0 0 0 4.6 14h6.8a1.3 1.3 0 0 0 1.3-1.3V5.5L9.2 2Z" />
            <path d="M9 2.2V5.7h3.5" />
          </svg>
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`absolute h-[14px] w-[14px] text-[#16A34A] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#4ADE80] ${
              copied ? "scale-100 opacity-100" : "scale-50 opacity-0"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m3.5 8.4 3 3 6-6.2" />
          </svg>
        </span>

        {/* Filename segments: head + [ellipsis <-> middle zipper] + tail */}
        <span className="inline-flex min-w-0 items-center">
          <span className="font-medium text-[#141414] dark:text-[#FAFAFA]">{parts.head}</span>

          {parts.canTruncate ? (
            <>
              <span
                ref={ellipsisSlotRef}
                aria-hidden="true"
                className="inline-flex items-center justify-center overflow-hidden"
                style={{ width: `${ellipsisWRef.current}px` }}
              >
                <span className="mx-[3px] inline-flex h-[18px] items-center rounded-[5px] bg-black/[0.06] px-[5px] text-[11px] leading-none font-medium text-[#6E6E6E] dark:bg-white/[0.08] dark:text-[#8E8E8E]">
                  ···
                </span>
              </span>

              <span
                ref={middleSlotRef}
                className="inline-flex items-center justify-center overflow-hidden"
                style={{ width: "0px" }}
              >
                <span
                  ref={middleInnerRef}
                  className="inline-block text-[#525252] dark:text-[#B5B5B5]"
                  style={{ opacity: 0 }}
                >
                  {parts.middle}
                </span>
              </span>
            </>
          ) : null}

          <span className="font-medium text-[#141414] dark:text-[#FAFAFA]">{parts.tailStem}</span>
          {parts.tailExt ? (
            <span className="text-[#6E6E6E] dark:text-[#8A8A8A]">{parts.tailExt}</span>
          ) : null}
        </span>
      </button>
    </div>
  );
});
