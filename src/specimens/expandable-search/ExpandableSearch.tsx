"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface ExpandableSearchHandle {
  /** Visually expand the capsule during auto-demo without hijacking DOM focus. */
  previewOpen: () => void;
  /** Set query text during auto-demo. */
  setPreviewQuery: (text: string) => void;
  /** Clear query text while keeping the capsule expanded. */
  clearQuery: () => void;
  /** Smoothly retract back into the circular icon button. */
  previewClose: () => void;
  /** Reset back to collapsed empty state. */
  reset: () => void;
}

export interface ExpandableSearchProps {
  /** Controlled query value. Omit to manage state internally. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Controlled expanded state. Omit to manage state internally. */
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Fired when user submits the query with Enter. */
  onSubmit?: (value: string) => void;
  /** Target capsule width when expanded in pixels (default `228`, clamped to container). */
  expandedWidth?: number;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ExpandableSearchHandle>;
}

const SIZE = 40;
const DEFAULT_EXPANDED_W = 228;
const OPEN_K = 390;
const OPEN_ZETA = 0.78;
const SCALE_K = 520;
const SCALE_ZETA = 0.64;
const CLEAR_K = 480;
const CLEAR_ZETA = 0.72;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

export function ExpandableSearch({
  value: controlledValue,
  defaultValue = "",
  onChange,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onExpandedChange,
  onSubmit,
  expandedWidth = DEFAULT_EXPANDED_W,
  placeholder = "Search…",
  ariaLabel = "Search",
  disabled = false,
  className = "",
  ref,
}: ExpandableSearchProps) {
  const isValueControlled = controlledValue !== undefined;
  const isExpandedControlled = controlledExpanded !== undefined;

  const [internalValue, setInternalValue] = useState(defaultValue);
  const query = isValueControlled ? controlledValue : internalValue;

  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const expanded = isExpandedControlled ? controlledExpanded : internalExpanded;

  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const hostRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const inputWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const clearBtnRef = useRef<HTMLButtonElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const expandedWRef = useRef(expandedWidth);
  const expandedRef = useRef(expanded);
  const visualExpandedRef = useRef(expanded || previewExpanded);
  const queryRef = useRef(query);
  const disabledRef = useRef(disabled);
  const reducedRef = useRef(false);
  const shouldFocusRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onExpandedChangeRef = useRef(onExpandedChange);
  const onSubmitRef = useRef(onSubmit);

  const springRef = useRef({
    rafId: 0,
    lastTime: 0,
    progress: expanded ? 1 : 0,
    progressVel: 0,
    targetProgress: expanded ? 1 : 0,
    scale: 1,
    scaleVel: 0,
    targetScale: 1,
    clearP: query.length > 0 && expanded ? 1 : 0,
    clearVel: 0,
    targetClearP: query.length > 0 && expanded ? 1 : 0,
  });

  const isVisualExpanded = expanded || previewExpanded;

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  useEffect(() => {
    visualExpandedRef.current = isVisualExpanded;
  }, [isVisualExpanded]);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onExpandedChangeRef.current = onExpandedChange;
  }, [onExpandedChange]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      setHovered(false);
      setFocused(false);
      setPreviewExpanded(false);
    }
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintVisuals = useCallback(() => {
    const sp = springRef.current;
    const p = clamp(sp.progress, -0.06, 1.08);
    const clampedP = clamp(sp.progress, 0, 1);
    const w = Math.max(SIZE, SIZE + (expandedWRef.current - SIZE) * p);

    if (pillRef.current) {
      pillRef.current.style.width = `${w.toFixed(2)}px`;
      pillRef.current.style.transform =
        Math.abs(sp.scale - 1) < 0.001 ? "none" : `scale(${sp.scale.toFixed(4)})`;
    }

    if (inputWrapRef.current) {
      const reveal = clamp((clampedP - 0.16) / 0.62, 0, 1);
      inputWrapRef.current.style.opacity = reveal.toFixed(3);
      const slideX = (1 - reveal) * 6;
      inputWrapRef.current.style.transform =
        slideX < 0.08 ? "none" : `translate(${slideX.toFixed(2)}px, 0px)`;
      inputWrapRef.current.style.pointerEvents = visualExpandedRef.current && reveal > 0.5 ? "auto" : "none";
    }

    if (clearBtnRef.current) {
      const cp = clamp(sp.clearP, 0, 1.15);
      const op = clamp(cp, 0, 1);
      const sc = 0.62 + cp * 0.38;
      clearBtnRef.current.style.opacity = op.toFixed(3);
      clearBtnRef.current.style.transform =
        Math.abs(sc - 1) < 0.002 ? "none" : `scale(${sc.toFixed(4)})`;
      clearBtnRef.current.style.pointerEvents = op > 0.5 ? "auto" : "none";
    }
  }, []);

  const kickSpring = useCallback(() => {
    const sp = springRef.current;
    if (sp.rafId !== 0) return;
    sp.lastTime = 0;

    const openDamp = 2 * Math.sqrt(OPEN_K) * OPEN_ZETA;
    const scaleDamp = 2 * Math.sqrt(SCALE_K) * SCALE_ZETA;
    const clearDamp = 2 * Math.sqrt(CLEAR_K) * CLEAR_ZETA;

    const tick = (now: number) => {
      const dt = stepDt(now, sp.lastTime);
      sp.lastTime = now;

      if (reducedRef.current) {
        sp.progress = sp.targetProgress;
        sp.progressVel = 0;
        sp.scale = sp.targetScale;
        sp.scaleVel = 0;
        sp.clearP = sp.targetClearP;
        sp.clearVel = 0;
        paintVisuals();
        sp.rafId = 0;
        return;
      }

      const [np, pv] = stepSpring(sp.progress, sp.progressVel, sp.targetProgress, OPEN_K, openDamp, dt);
      sp.progress = np;
      sp.progressVel = pv;

      const [ns, sv] = stepSpring(sp.scale, sp.scaleVel, sp.targetScale, SCALE_K, scaleDamp, dt);
      sp.scale = ns;
      sp.scaleVel = sv;

      const [nc, cv] = stepSpring(sp.clearP, sp.clearVel, sp.targetClearP, CLEAR_K, clearDamp, dt);
      sp.clearP = nc;
      sp.clearVel = cv;

      paintVisuals();

      const settled =
        Math.abs(sp.progress - sp.targetProgress) < 0.002 &&
        Math.abs(sp.progressVel) < 0.01 &&
        Math.abs(sp.scale - sp.targetScale) < 0.001 &&
        Math.abs(sp.scaleVel) < 0.01 &&
        Math.abs(sp.clearP - sp.targetClearP) < 0.003 &&
        Math.abs(sp.clearVel) < 0.015;

      if (settled) {
        sp.progress = sp.targetProgress;
        sp.progressVel = 0;
        sp.scale = sp.targetScale;
        sp.scaleVel = 0;
        sp.clearP = sp.targetClearP;
        sp.clearVel = 0;
        paintVisuals();
        sp.rafId = 0;
        return;
      }

      sp.rafId = window.requestAnimationFrame(tick);
    };

    sp.rafId = window.requestAnimationFrame(tick);
  }, [paintVisuals]);

  // Measure container so expanded capsule stays fluid on narrow cards
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const sync = () => {
      const avail = host.clientWidth;
      if (avail > 0) {
        expandedWRef.current = clamp(Math.min(expandedWidth, avail), SIZE + 80, expandedWidth);
      }
      paintVisuals();
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, [expandedWidth, paintVisuals]);

  // Keep spring targets synced with state
  useEffect(() => {
    const sp = springRef.current;
    sp.targetProgress = isVisualExpanded ? 1 : 0;
    sp.targetClearP = isVisualExpanded && query.length > 0 ? 1 : 0;
    kickSpring();
  }, [isVisualExpanded, query, kickSpring]);

  // Focus input only when triggered by real user interaction
  useEffect(() => {
    if (expanded && shouldFocusRef.current) {
      shouldFocusRef.current = false;
      const input = inputRef.current;
      if (input) {
        input.focus({ preventScroll: true });
      }
    }
  }, [expanded]);

  useEffect(() => {
    const sp = springRef.current;
    return () => {
      if (sp.rafId !== 0) {
        window.cancelAnimationFrame(sp.rafId);
        sp.rafId = 0;
      }
    };
  }, []);

  const setExpandedState = useCallback(
    (next: boolean, focusInput = false) => {
      shouldFocusRef.current = next && focusInput;
      if (!next) setPreviewExpanded(false);
      if (!isExpandedControlled) setInternalExpanded(next);
      if (expandedRef.current !== next) onExpandedChangeRef.current?.(next);
      setLiveStatus(next ? "Search opened" : "Search closed");
    },
    [isExpandedControlled]
  );

  const setQueryState = useCallback(
    (next: string) => {
      if (!isValueControlled) setInternalValue(next);
      onChangeRef.current?.(next);
    },
    [isValueControlled]
  );

  const handleOpen = useCallback(() => {
    if (disabledRef.current) return;
    setPreviewExpanded(false);
    setExpandedState(true, true);
    if (expandedRef.current) {
      inputRef.current?.focus({ preventScroll: true });
    }
    springRef.current.targetScale = 1;
    springRef.current.scaleVel = 1.6;
    kickSpring();
  }, [kickSpring, setExpandedState]);

  const handleClear = useCallback(
    (keepFocus = true) => {
      setQueryState("");
      setLiveStatus("Search cleared");
      if (keepFocus && inputRef.current) {
        inputRef.current.focus({ preventScroll: true });
      }
    },
    [setQueryState]
  );

  const handleCollapse = useCallback(
    (returnFocus = false) => {
      setQueryState("");
      setExpandedState(false, false);
      setFocused(false);
      if (returnFocus) {
        window.requestAnimationFrame(() => triggerBtnRef.current?.focus({ preventScroll: true }));
      }
    },
    [setExpandedState, setQueryState]
  );

  useImperativeHandle(
    ref,
    () => ({
      previewOpen() {
        setPreviewExpanded(true);
      },
      setPreviewQuery(text: string) {
        setQueryState(text);
      },
      clearQuery() {
        setQueryState("");
      },
      previewClose() {
        setPreviewExpanded(false);
      },
      reset() {
        setPreviewExpanded(false);
        setFocused(false);
        setQueryState("");
        if (!isExpandedControlled) setInternalExpanded(defaultExpanded);
      },
    }),
    [defaultExpanded, isExpandedControlled, setQueryState]
  );

  return (
    <div ref={hostRef} className={`flex w-full items-center justify-center ${className}`}>
      <div
        ref={pillRef}
        data-testid="expandable-search"
        data-expanded={isVisualExpanded ? "true" : "false"}
        data-has-value={query.length > 0 ? "true" : "false"}
        onPointerEnter={() => {
          if (!disabledRef.current) setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
        onPointerDown={() => {
          if (disabledRef.current || isVisualExpanded) return;
          springRef.current.targetScale = 0.93;
          kickSpring();
        }}
        onPointerUp={() => {
          springRef.current.targetScale = 1;
          kickSpring();
        }}
        onPointerCancel={() => {
          springRef.current.targetScale = 1;
          kickSpring();
        }}
        onClick={() => {
          if (!disabledRef.current && (!expanded || previewExpanded)) {
            handleOpen();
          }
        }}
        className={`relative flex h-[40px] items-center overflow-hidden rounded-full transition-[background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none ${
          disabled
            ? "pointer-events-none bg-[#EFEFEF] dark:bg-[#222222]"
            : focused || previewExpanded
              ? "bg-[#EFEFEF] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)] dark:bg-[#242424] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
              : isVisualExpanded
                ? "bg-[#EFEFEF] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                : hovered
                  ? "cursor-pointer bg-[#E5E5E5] dark:bg-[#2B2B2B]"
                  : "cursor-pointer bg-[#EFEFEF] dark:bg-[#222222]"
        }`}
        style={{ width: `${isVisualExpanded ? expandedWidth : SIZE}px` }}
      >
        {/* Anchored magnifying glass sits dead-center at left:12px when collapsed (40px wide) */}
        <button
          ref={triggerBtnRef}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={isVisualExpanded}
          onPointerDown={(e) => {
            // Keep input focused when clicking the leading icon on an already-expanded empty bar
            if (expandedRef.current) e.preventDefault();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!expanded) {
              handleOpen();
            } else {
              inputRef.current?.focus({ preventScroll: true });
            }
          }}
          className={`inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent outline-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:focus-visible:outline-white/45 motion-reduce:transition-none ${
            isVisualExpanded || hovered
              ? "text-[#111111] dark:text-[#FAFAFA]"
              : "text-[#303030] dark:text-[#E6E6E6]"
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="6.25" stroke="currentColor" strokeWidth="1.9" />
            <path d="M15.8 15.8L20 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </button>

        {/* Input & clear button fade smoothly as capsule springs open */}
        <div
          ref={inputWrapRef}
          className="flex min-w-0 flex-1 items-center pr-[9px]"
          style={{ opacity: isVisualExpanded ? 1 : 0 }}
        >
          {previewExpanded && !expanded ? (
            <span
              aria-hidden="true"
              className={`min-w-0 flex-1 truncate text-[13.5px] leading-none tracking-[-0.01em] ${
                query.length > 0 ? "text-[#141414] dark:text-[#F2F2F2]" : "text-[#8A8A8A] dark:text-[#737373]"
              }`}
            >
              {query.length > 0 ? query : placeholder}
            </span>
          ) : (
            <input
              ref={inputRef}
              type="text"
              tabIndex={expanded ? 0 : -1}
              disabled={disabled}
              aria-label={ariaLabel}
              value={query}
              placeholder={placeholder}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false);
                if (queryRef.current.trim().length === 0) {
                  setExpandedState(false, false);
                }
              }}
              onChange={(e) => setQueryState(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  handleCollapse(true);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  onSubmitRef.current?.(queryRef.current.trim());
                }
              }}
              className="h-[40px] min-w-0 flex-1 bg-transparent text-[13.5px] leading-none font-normal tracking-[-0.01em] text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#F2F2F2] dark:placeholder:text-[#737373]"
            />
          )}

          <button
            ref={clearBtnRef}
            type="button"
            tabIndex={expanded && query.length > 0 ? 0 : -1}
            aria-label="Clear search"
            onPointerDown={(e) => {
              // Keep input focused when clearing so capsule never collapses
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleClear(true);
            }}
            className="ml-[4px] inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.07] text-[#5E5E5E] outline-none transition-[background-color,color] duration-150 ease-out hover:bg-black/[0.14] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:bg-white/[0.08] dark:text-[#BDBDBD] dark:hover:bg-white/[0.16] dark:hover:text-[#FAFAFA] dark:focus-visible:outline-white/45 motion-reduce:transition-none"
            style={{ opacity: isVisualExpanded && query.length > 0 ? 1 : 0 }}
          >
            <svg viewBox="0 0 12 12" className="h-[9.5px] w-[9.5px]" fill="none" aria-hidden="true">
              <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
