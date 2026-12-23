"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Bell, SlidersHorizontal, Users } from "lucide-react";

export interface ToolbarPopoverItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  ariaLabel?: string;
  /** Target floating window width in px when this item is active (default: 228). */
  width?: number;
  /** Optional badge or status indicator overlaid at the trigger corner. */
  badge?: React.ReactNode;
  /** Body rendered inside the shared floating popover window. */
  content: React.ReactNode;
}

export interface AnchoredToolbarPopoverProps {
  /** Toolbar tabs sharing the single anchored floating window. */
  items?: readonly ToolbarPopoverItem[];
  /** Left-side toolbar branding or workspace title node. */
  brand?: React.ReactNode;
  /** Controlled active tab id (`null` = closed). */
  openTab?: string | null;
  /** Initial active tab id when uncontrolled. */
  defaultOpenTab?: string | null;
  /** Fired whenever the open panel opens, switches tabs, or closes. */
  onOpenTabChange?: (nextId: string | null) => void;
  /** Optional polite screen-reader announcement string. */
  announcement?: string;
  disabled?: boolean;
  onInteract?: () => void;
  className?: string;
}

const DEFAULT_WIDTH = 228;
const PANEL_TOP_OFFSET = 42; // 36px toolbar + 6px gap

const OPEN_K = 440;
const OPEN_DAMP = 2 * Math.sqrt(OPEN_K) * 0.84;
const FRAME_K = 380;
const FRAME_DAMP = 2 * Math.sqrt(FRAME_K) * 0.84;
const PILL_K = 420;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;

const DEFAULT_ITEMS: readonly ToolbarPopoverItem[] = [
  {
    id: "activity",
    label: "Team",
    width: 224,
    icon: <Users className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
    content: (
      <div className="flex flex-col gap-[6px]">
        <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">Team</div>
        <div className="rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#666666] dark:bg-[#242424] dark:text-[#A3A3A3]">
          3 members active in workspace
        </div>
      </div>
    ),
  },
  {
    id: "alerts",
    label: "Alerts",
    width: 240,
    icon: <Bell className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />,
    content: (
      <div className="flex flex-col gap-[6px]">
        <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">Alerts</div>
        <div className="rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#333333] dark:bg-[#242424] dark:text-[#D4D4D4]">
          Build #418 deployed to production
        </div>
        <div className="rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#666666] dark:bg-[#242424] dark:text-[#A3A3A3]">
          New comment on header spec
        </div>
      </div>
    ),
  },
  {
    id: "controls",
    label: "Preferences",
    width: 204,
    icon: (
      <SlidersHorizontal className="h-[13.5px] w-[13.5px]" strokeWidth={2} aria-hidden="true" />
    ),
    content: (
      <div className="flex flex-col gap-[6px]">
        <div className="px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]">
          Preferences
        </div>
        <div className="rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#666666] dark:bg-[#242424] dark:text-[#A3A3A3]">
          Auto-sync enabled
        </div>
      </div>
    ),
  },
];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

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

export function AnchoredToolbarPopover({
  items = DEFAULT_ITEMS,
  brand,
  openTab: controlledOpenTab,
  defaultOpenTab = null,
  onOpenTabChange,
  announcement = "",
  disabled = false,
  onInteract,
  className = "",
}: AnchoredToolbarPopoverProps) {
  const uid = useId();
  const panelId = `${uid}-panel`;

  const [internalOpenTab, setInternalOpenTab] = useState<string | null>(defaultOpenTab);
  const activeTab = controlledOpenTab !== undefined ? controlledOpenTab : internalOpenTab;

  const fallbackId = items[0]?.id ?? "";
  const [renderedTab, setRenderedTab] = useState<string>(defaultOpenTab ?? fallbackId);
  const [navDir, setNavDir] = useState<-1 | 0 | 1>(0);
  const [contentSettled, setContentSettled] = useState(true);
  const [liveStatus, setLiveStatus] = useState("");

  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const innerContentRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const itemsRef = useRef(items);
  const activeTabRef = useRef<string | null>(activeTab);
  const prevTabRef = useRef<string | null>(activeTab);
  const manualActionRef = useRef(false);
  const reducedRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onOpenTabChangeRef = useRef(onOpenTabChange);
  const onInteractRef = useRef(onInteract);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    open: activeTab ? 1 : 0,
    openVel: 0,
    targetOpen: activeTab ? 1 : 0,
    x: 24,
    xVel: 0,
    targetX: 24,
    w: items[0]?.width ?? DEFAULT_WIDTH,
    wVel: 0,
    targetW: items[0]?.width ?? DEFAULT_WIDTH,
    h: 120,
    hVel: 0,
    targetH: 120,
    originX: 120,
    pillX: 0,
    pillXVel: 0,
    targetPillX: 0,
    pillW: 28,
    pillWVel: 0,
    targetPillW: 28,
  });

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    onOpenTabChangeRef.current = onOpenTabChange;
  }, [onOpenTabChange]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) setLiveStatus("");
  }, [disabled]);

  const paintPopover = useCallback(() => {
    const p = phys.current;
    if (popoverRef.current) {
      const op = clamp(p.open * 1.35, 0, 1);
      const scale = 0.92 + 0.08 * clamp(p.open, 0, 1.04);
      const dropY = -6 * (1 - p.open);
      const origin = clamp(p.originX, 18, Math.max(18, p.w - 18));

      popoverRef.current.style.width = `${Math.max(160, p.w).toFixed(2)}px`;
      popoverRef.current.style.height = `${Math.max(44, p.h).toFixed(2)}px`;
      popoverRef.current.style.transformOrigin = `${origin.toFixed(1)}px 0px`;
      popoverRef.current.style.transform = `translate(${p.x.toFixed(2)}px, ${dropY.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      popoverRef.current.style.opacity = op.toFixed(3);
    }

    if (pillRef.current) {
      const pillOp = clamp(p.open * 1.25, 0, 1);
      pillRef.current.style.width = `${Math.max(20, p.pillW).toFixed(2)}px`;
      pillRef.current.style.transform = `translate(${p.pillX.toFixed(2)}px, 0)`;
      pillRef.current.style.opacity = pillOp.toFixed(3);
    }
  }, []);

  const computeAnchorTarget = useCallback((tabId: string) => {
    const list = itemsRef.current;
    const cfg = list.find((t) => t.id === tabId) ?? list[0];
    const barW = barRef.current?.offsetWidth || 264;
    const btn = triggerRefs.current[tabId];
    const panelW = Math.min(cfg?.width ?? DEFAULT_WIDTH, barW);

    let btnCenter = barW - 44;
    let pillX = 0;
    let pillW = 28;
    if (btn && barRef.current) {
      const barRect = barRef.current.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      if (barRect.width > 0) {
        btnCenter = btnRect.left - barRect.left + btnRect.width * 0.5;
      }
      pillX = btn.offsetLeft;
      pillW = btn.offsetWidth;
    }

    const idealLeft = btnCenter - panelW * 0.5;
    const left = clamp(idealLeft, 0, Math.max(0, barW - panelW));
    const originX = clamp(btnCenter - left, 18, panelW - 18);

    return { left, width: panelW, originX, pillX, pillW };
  }, []);

  const syncTargetHeight = useCallback(() => {
    const el = innerContentRef.current;
    if (!el) return;
    const measuredH = el.offsetHeight;
    if (measuredH <= 0) return;

    const p = phys.current;
    if (Math.abs(measuredH - p.targetH) < 0.5) return;
    p.targetH = measuredH;
    if (reducedRef.current || p.open <= 0.02) {
      p.h = measuredH;
      p.hVel = 0;
      paintPopover();
    } else {
      wakeRef.current();
    }
  }, [paintPopover]);

  const commitTab = useCallback(
    (nextTab: string | null, announce = false) => {
      manualActionRef.current = announce;
      if (controlledOpenTab === undefined) setInternalOpenTab(nextTab);
      onOpenTabChangeRef.current?.(nextTab);
    },
    [controlledOpenTab]
  );

  // Sync panel springs, origin, direction, and height whenever activeTab or panel content updates
  useLayoutEffect(() => {
    const prevTab = prevTabRef.current;
    prevTabRef.current = activeTab;
    const wasManual = manualActionRef.current;
    manualActionRef.current = false;

    const p = phys.current;
    if (activeTab === null) {
      p.targetOpen = 0;
      if (wasManual) setLiveStatus("Panel closed");
      if (reducedRef.current) {
        p.open = 0;
        p.openVel = 0;
        paintPopover();
      } else {
        wakeRef.current();
      }
      return;
    }

    const list = itemsRef.current;
    const prevIdx = prevTab ? list.findIndex((t) => t.id === prevTab) : -1;
    const nextIdx = list.findIndex((t) => t.id === activeTab);
    const openingFresh = prevTab === null && p.open <= 0.04;
    const dir: -1 | 0 | 1 =
      prevIdx >= 0 && nextIdx !== prevIdx ? (nextIdx > prevIdx ? 1 : -1) : 0;

    setNavDir(dir);
    setRenderedTab(activeTab);
    if (dir !== 0 && !reducedRef.current) {
      setContentSettled(false);
      requestAnimationFrame(() => setContentSettled(true));
    } else {
      setContentSettled(true);
    }

    const frame = computeAnchorTarget(activeTab);
    p.targetOpen = 1;
    p.targetX = frame.left;
    p.targetW = frame.width;
    p.originX = frame.originX;
    p.targetPillX = frame.pillX;
    p.targetPillW = frame.pillW;

    if (openingFresh || reducedRef.current) {
      p.x = frame.left;
      p.xVel = 0;
      p.w = frame.width;
      p.wVel = 0;
      p.pillX = frame.pillX;
      p.pillXVel = 0;
      p.pillW = frame.pillW;
      p.pillWVel = 0;
      if (reducedRef.current) {
        p.open = 1;
        p.openVel = 0;
      }
    }

    if (wasManual) {
      const label = list[nextIdx]?.label ?? activeTab;
      setLiveStatus(`${label} opened`);
    }

    syncTargetHeight();
    paintPopover();
    wakeRef.current();
  }, [activeTab, computeAnchorTarget, paintPopover, syncTargetHeight]);

  // Initial geometry setup & ResizeObserver tracking dynamic panel content heights
  useLayoutEffect(() => {
    const initial = activeTabRef.current ?? fallbackId;
    if (initial) {
      const frame = computeAnchorTarget(initial);
      const p = phys.current;
      p.x = p.targetX = frame.left;
      p.w = p.targetW = frame.width;
      p.originX = frame.originX;
      p.pillX = p.targetPillX = frame.pillX;
      p.pillW = p.targetPillW = frame.pillW;
    }

    syncTargetHeight();
    paintPopover();

    const contentEl = innerContentRef.current;
    const barEl = barRef.current;
    if (!contentEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      syncTargetHeight();
      const cur = activeTabRef.current;
      if (!cur) return;
      const frame = computeAnchorTarget(cur);
      const p = phys.current;
      p.targetX = frame.left;
      p.targetW = frame.width;
      p.originX = frame.originX;
      p.targetPillX = frame.pillX;
      p.targetPillW = frame.pillW;
      wakeRef.current();
    });
    ro.observe(contentEl);
    if (barEl) ro.observe(barEl);
    return () => ro.disconnect();
  }, [computeAnchorTarget, fallbackId, paintPopover, syncTargetHeight]);

  const renderedItem = items.find((item) => item.id === renderedTab) ?? items[0];

  useLayoutEffect(() => {
    syncTargetHeight();
  }, [renderedItem?.id, renderedItem?.content, syncTargetHeight]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      if (mq.matches) {
        const p = phys.current;
        p.open = p.targetOpen;
        p.x = p.targetX;
        p.w = p.targetW;
        p.h = p.targetH;
        p.pillX = p.targetPillX;
        p.pillW = p.targetPillW;
        p.openVel = p.xVel = p.wVel = p.hVel = p.pillXVel = p.pillWVel = 0;
        setContentSettled(true);
        paintPopover();
      }
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [paintPopover]);

  // Demand-driven 2nd-order rAF spring loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        p.open = p.targetOpen;
        p.x = p.targetX;
        p.w = p.targetW;
        p.h = p.targetH;
        p.pillX = p.targetPillX;
        p.pillW = p.targetPillW;
        p.openVel = p.xVel = p.wVel = p.hVel = p.pillXVel = p.pillWVel = 0;
        paintPopover();
        lastTs = 0;
        return;
      }

      [p.open, p.openVel] = stepSpring(p.open, p.openVel, p.targetOpen, OPEN_K, OPEN_DAMP, dt);
      [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, FRAME_K, FRAME_DAMP, dt);
      [p.w, p.wVel] = stepSpring(p.w, p.wVel, p.targetW, FRAME_K, FRAME_DAMP, dt);
      [p.h, p.hVel] = stepSpring(p.h, p.hVel, p.targetH, FRAME_K, FRAME_DAMP, dt);
      [p.pillX, p.pillXVel] = stepSpring(p.pillX, p.pillXVel, p.targetPillX, PILL_K, PILL_DAMP, dt);
      [p.pillW, p.pillWVel] = stepSpring(p.pillW, p.pillWVel, p.targetPillW, PILL_K, PILL_DAMP, dt);

      const openDone = Math.abs(p.targetOpen - p.open) < 0.002 && Math.abs(p.openVel) < 0.01;
      const xDone = Math.abs(p.targetX - p.x) < 0.08 && Math.abs(p.xVel) < 0.3;
      const wDone = Math.abs(p.targetW - p.w) < 0.08 && Math.abs(p.wVel) < 0.3;
      const hDone = Math.abs(p.targetH - p.h) < 0.08 && Math.abs(p.hVel) < 0.3;
      const pxDone = Math.abs(p.targetPillX - p.pillX) < 0.06 && Math.abs(p.pillXVel) < 0.25;
      const pwDone = Math.abs(p.targetPillW - p.pillW) < 0.06 && Math.abs(p.pillWVel) < 0.25;

      if (openDone) {
        p.open = p.targetOpen;
        p.openVel = 0;
      }
      if (xDone) {
        p.x = p.targetX;
        p.xVel = 0;
      }
      if (wDone) {
        p.w = p.targetW;
        p.wVel = 0;
      }
      if (hDone) {
        p.h = p.targetH;
        p.hVel = 0;
      }
      if (pxDone) {
        p.pillX = p.targetPillX;
        p.pillXVel = 0;
      }
      if (pwDone) {
        p.pillW = p.targetPillW;
        p.pillWVel = 0;
      }

      paintPopover();

      if (!openDone || !xDone || !wDone || !hDone || !pxDone || !pwDone) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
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
  }, [paintPopover]);

  // Light-dismiss when clicking anywhere outside this toolbar + popover
  useEffect(() => {
    if (!activeTab) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (disabledRef.current) return;
      const target = e.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        onInteractRef.current?.();
        commitTab(null, false);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [activeTab, commitTab]);

  const isOpen = activeTab !== null;
  const resolvedBrand = brand ?? (
    <span className="truncate text-[12px] leading-none font-medium tracking-[-0.015em] text-[#141414] dark:text-[#EDEDED]">
      Workspace
    </span>
  );

  return (
    <div
      ref={rootRef}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Escape" && activeTabRef.current !== null) {
          e.preventDefault();
          e.stopPropagation();
          const returnBtn = triggerRefs.current[activeTabRef.current];
          commitTab(null, true);
          requestAnimationFrame(() => returnBtn?.focus());
        }
      }}
      data-testid="anchored-toolbar-popover"
      data-open={isOpen ? "true" : "false"}
      data-active-tab={activeTab ?? ""}
      className={`relative w-[264px] max-w-full select-none ${className}`}
    >
      {/* Top App Toolbar */}
      <div
        ref={barRef}
        className="relative z-20 flex h-[36px] w-full items-center justify-between rounded-[14px] bg-[#F3F3F3] pr-[5px] pl-[11px] dark:bg-[#0C0C0C]"
      >
        <div className="flex min-w-0 items-center">{resolvedBrand}</div>

        <div className="relative flex items-center gap-[2px]">
          <span
            ref={pillRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 z-0 rounded-[9px] bg-[#E2E2E2] opacity-0 dark:bg-[#242424]"
          />

          {items.map((item, idx) => {
            const tabOpen = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  triggerRefs.current[item.id] = el;
                }}
                type="button"
                data-testid={`toolbar-trigger-${item.id}`}
                aria-label={item.ariaLabel ?? item.label}
                aria-expanded={tabOpen}
                aria-controls={panelId}
                disabled={disabled}
                onClick={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  onInteractRef.current?.();
                  commitTab(activeTab === item.id ? null : item.id, true);
                }}
                onKeyDown={(e) => {
                  if (disabled || items.length === 0) return;
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    const next = items[(idx + 1) % items.length].id;
                    triggerRefs.current[next]?.focus();
                    if (activeTabRef.current !== null) commitTab(next, true);
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    const prev = items[(idx - 1 + items.length) % items.length].id;
                    triggerRefs.current[prev]?.focus();
                    if (activeTabRef.current !== null) commitTab(prev, true);
                  }
                }}
                className={`relative z-10 inline-flex h-[26px] w-[28px] items-center justify-center rounded-[9px] transition-[color,background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/40 dark:focus-visible:outline-white/70 motion-reduce:transition-none ${
                  disabled
                    ? "pointer-events-none"
                    : "cursor-pointer active:scale-[0.94] [@media(hover:hover)]:hover:bg-black/[0.055] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-white/[0.06] dark:[@media(hover:hover)]:hover:text-[#EDEDED]"
                } ${tabOpen ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#9A9A9A]"}`}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Anchored Floating Window */}
      <div
        ref={popoverRef}
        id={panelId}
        role="region"
        aria-label={renderedItem?.label ?? "Toolbar popover"}
        aria-hidden={!isOpen}
        inert={!isOpen}
        data-testid="floating-popover-window"
        onClick={(e) => {
          if (!disabled) e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (!disabled) e.stopPropagation();
        }}
        style={{
          top: `${PANEL_TOP_OFFSET}px`,
          left: 0,
          opacity: 0,
          pointerEvents: isOpen ? "auto" : "none",
        }}
        className="absolute z-30 overflow-hidden rounded-[15px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#1C1C1C] dark:shadow-[0_14px_32px_-6px_rgba(0,0,0,0.55)] dark:ring-0"
      >
        <div ref={innerContentRef} className="w-full p-[10px]">
          <div
            className="transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              opacity: contentSettled ? 1 : 0,
              transform: contentSettled
                ? "translate(0px, 0)"
                : `translate(${navDir * 7}px, 0)`,
            }}
          >
            {renderedItem?.content}
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {announcement || liveStatus}
      </span>
    </div>
  );
}
