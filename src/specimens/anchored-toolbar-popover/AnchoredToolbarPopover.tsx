"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Bell, SlidersHorizontal, Users } from "lucide-react";

export interface ToolbarPopoverItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  ariaLabel?: string;
  width?: number;
  badge?: React.ReactNode;
  content: React.ReactNode;
}

export interface AnchoredToolbarPopoverProps {
  items?: readonly ToolbarPopoverItem[];
  brand?: React.ReactNode;
  openTab?: string | null;
  defaultOpenTab?: string | null;
  onOpenTabChange?: (nextId: string | null) => void;
  announcement?: string;
  disabled?: boolean;
  onInteract?: () => void;
  className?: string;
}

interface Spring {
  v: number;
  vel: number;
  t: number;
}

const DEFAULT_WIDTH = 228;
const PANEL_TOP_OFFSET = 42;
const OPEN_K = 440, OPEN_D = 2 * Math.sqrt(OPEN_K) * 0.84;
const FRAME_K = 380, FRAME_D = 2 * Math.sqrt(FRAME_K) * 0.84;
const PILL_K = 420, PILL_D = 2 * Math.sqrt(PILL_K) * 0.82;

const ic = "h-[13.5px] w-[13.5px]";
const headCls = "px-[2px] text-[11px] leading-none font-medium text-[#141414] dark:text-[#F5F5F5]";
const rowCls = "rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#666666] dark:bg-[#242424] dark:text-[#A3A3A3]";

const DEFAULT_ITEMS: readonly ToolbarPopoverItem[] = [
  {
    id: "activity", label: "Team", width: 224,
    icon: <Users className={ic} strokeWidth={2} aria-hidden="true" />,
    content: <div className="flex flex-col gap-[6px]"><div className={headCls}>Team</div><div className={rowCls}>3 members active in workspace</div></div>,
  },
  {
    id: "alerts", label: "Alerts", width: 240,
    icon: <Bell className={ic} strokeWidth={2} aria-hidden="true" />,
    content: (
      <div className="flex flex-col gap-[6px]">
        <div className={headCls}>Alerts</div>
        <div className="rounded-[9px] bg-[#F3F3F3] px-[8px] py-[7px] text-[11px] text-[#333333] dark:bg-[#242424] dark:text-[#D4D4D4]">Build #418 deployed to production</div>
        <div className={rowCls}>New comment on header spec</div>
      </div>
    ),
  },
  {
    id: "controls", label: "Preferences", width: 204,
    icon: <SlidersHorizontal className={ic} strokeWidth={2} aria-hidden="true" />,
    content: <div className="flex flex-col gap-[6px]"><div className={headCls}>Preferences</div><div className={rowCls}>Auto-sync enabled</div></div>,
  },
];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const mkSp = (v: number): Spring => ({ v, vel: 0, t: v });
const snapSp = (sp: Spring, val = sp.t) => { sp.v = sp.t = val; sp.vel = 0; };

function stepSp(sp: Spring, k: number, damp: number, dt: number, epsV: number, epsVel: number): boolean {
  sp.vel += ((sp.t - sp.v) * k - sp.vel * damp) * dt;
  sp.v += sp.vel * dt;
  if (Math.abs(sp.t - sp.v) < epsV && Math.abs(sp.vel) < epsVel) {
    sp.v = sp.t;
    sp.vel = 0;
    return false;
  }
  return true;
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
  const panelId = `${useId()}-panel`;
  const [internalOpenTab, setInternalOpenTab] = useState<string | null>(defaultOpenTab);
  const activeTab = controlledOpenTab !== undefined ? controlledOpenTab : internalOpenTab;

  const fallbackId = items[0]?.id ?? "";
  const [renderedTab, setRenderedTab] = useState<string>(defaultOpenTab ?? fallbackId);
  const [navDir, setNavDir] = useState<-1 | 0 | 1>(0);
  const [contentSettled, setContentSettled] = useState(true);
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef({
    root: null as HTMLDivElement | null,
    bar: null as HTMLDivElement | null,
    pill: null as HTMLSpanElement | null,
    popover: null as HTMLDivElement | null,
    content: null as HTMLDivElement | null,
    triggers: {} as Record<string, HTMLButtonElement | null>,
  });

  const initW = items[0]?.width ?? DEFAULT_WIDTH;
  const rt = useRef({
    items,
    activeTab,
    prevTab: activeTab,
    manual: false,
    reduced: false,
    disabled,
    onOpenTabChange,
    onInteract,
    wake: () => {},
    open: mkSp(activeTab ? 1 : 0),
    x: mkSp(24),
    w: mkSp(initW),
    h: mkSp(120),
    originX: 120,
    pillX: mkSp(0),
    pillW: mkSp(28),
  });

  useEffect(() => {
    const s = rt.current;
    s.items = items;
    s.activeTab = activeTab;
    s.onOpenTabChange = onOpenTabChange;
    s.onInteract = onInteract;
    s.disabled = disabled;
    if (disabled) setLiveStatus("");
  }, [items, activeTab, onOpenTabChange, onInteract, disabled]);

  const paintPopover = useCallback(() => {
    const s = rt.current;
    const d = dom.current;
    if (d.popover) {
      const op = clamp(s.open.v * 1.35, 0, 1);
      const scale = 0.92 + 0.08 * clamp(s.open.v, 0, 1.04);
      const dropY = -6 * (1 - s.open.v);
      const origin = clamp(s.originX, 18, Math.max(18, s.w.v - 18));
      d.popover.style.width = `${Math.max(160, s.w.v).toFixed(2)}px`;
      d.popover.style.height = `${Math.max(44, s.h.v).toFixed(2)}px`;
      d.popover.style.transformOrigin = `${origin.toFixed(1)}px 0px`;
      d.popover.style.transform = `translate(${s.x.v.toFixed(2)}px, ${dropY.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      d.popover.style.opacity = op.toFixed(3);
    }
    if (d.pill) {
      d.pill.style.width = `${Math.max(20, s.pillW.v).toFixed(2)}px`;
      d.pill.style.transform = `translate(${s.pillX.v.toFixed(2)}px, 0)`;
      d.pill.style.opacity = clamp(s.open.v * 1.25, 0, 1).toFixed(3);
    }
  }, []);

  const computeAnchor = useCallback((tabId: string) => {
    const list = rt.current.items;
    const cfg = list.find((t) => t.id === tabId) ?? list[0];
    const bar = dom.current.bar;
    const barW = bar?.offsetWidth || 264;
    const btn = dom.current.triggers[tabId];
    const panelW = Math.min(cfg?.width ?? DEFAULT_WIDTH, barW);

    let btnCenter = barW - 44;
    let pillX = 0;
    let pillW = 28;
    if (btn && bar) {
      const barRect = bar.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      if (barRect.width > 0) btnCenter = btnRect.left - barRect.left + btnRect.width * 0.5;
      pillX = btn.offsetLeft;
      pillW = btn.offsetWidth;
    }

    const left = clamp(btnCenter - panelW * 0.5, 0, Math.max(0, barW - panelW));
    return { left, width: panelW, originX: clamp(btnCenter - left, 18, panelW - 18), pillX, pillW };
  }, []);

  const syncTargetHeight = useCallback(() => {
    const measuredH = dom.current.content?.offsetHeight ?? 0;
    if (measuredH <= 0) return;
    const s = rt.current;
    if (Math.abs(measuredH - s.h.t) < 0.5) return;
    s.h.t = measuredH;
    if (s.reduced || s.open.v <= 0.02) {
      snapSp(s.h, measuredH);
      paintPopover();
    } else {
      s.wake();
    }
  }, [paintPopover]);

  const commitTab = useCallback(
    (nextTab: string | null, announce = false) => {
      rt.current.manual = announce;
      if (controlledOpenTab === undefined) setInternalOpenTab(nextTab);
      rt.current.onOpenTabChange?.(nextTab);
    },
    [controlledOpenTab]
  );

  useLayoutEffect(() => {
    const s = rt.current;
    const prevTab = s.prevTab;
    s.prevTab = activeTab;
    const wasManual = s.manual;
    s.manual = false;

    if (activeTab === null) {
      s.open.t = 0;
      if (wasManual) setLiveStatus("Panel closed");
      if (s.reduced) { snapSp(s.open, 0); paintPopover(); }
      else s.wake();
      return;
    }

    const list = s.items;
    const prevIdx = prevTab ? list.findIndex((t) => t.id === prevTab) : -1;
    const nextIdx = list.findIndex((t) => t.id === activeTab);
    const openingFresh = prevTab === null && s.open.v <= 0.04;
    const dir: -1 | 0 | 1 = prevIdx >= 0 && nextIdx !== prevIdx ? (nextIdx > prevIdx ? 1 : -1) : 0;

    setNavDir(dir);
    setRenderedTab(activeTab);
    if (dir !== 0 && !s.reduced) {
      setContentSettled(false);
      requestAnimationFrame(() => setContentSettled(true));
    } else {
      setContentSettled(true);
    }

    const f = computeAnchor(activeTab);
    s.open.t = 1;
    s.x.t = f.left; s.w.t = f.width; s.originX = f.originX;
    s.pillX.t = f.pillX; s.pillW.t = f.pillW;

    if (openingFresh || s.reduced) {
      snapSp(s.x, f.left); snapSp(s.w, f.width); snapSp(s.pillX, f.pillX); snapSp(s.pillW, f.pillW);
      if (s.reduced) snapSp(s.open, 1);
    }

    if (wasManual) setLiveStatus(`${list[nextIdx]?.label ?? activeTab} opened`);
    syncTargetHeight();
    paintPopover();
    s.wake();
  }, [activeTab, computeAnchor, paintPopover, syncTargetHeight]);

  useLayoutEffect(() => {
    const s = rt.current;
    const initial = s.activeTab ?? fallbackId;
    if (initial) {
      const f = computeAnchor(initial);
      snapSp(s.x, f.left); snapSp(s.w, f.width); s.originX = f.originX;
      snapSp(s.pillX, f.pillX); snapSp(s.pillW, f.pillW);
    }
    syncTargetHeight();
    paintPopover();

    const contentEl = dom.current.content;
    const barEl = dom.current.bar;
    if (!contentEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      syncTargetHeight();
      const cur = s.activeTab;
      if (!cur || (barEl && barEl.offsetWidth <= 0)) return;
      const f = computeAnchor(cur);
      s.x.t = f.left; s.w.t = f.width; s.originX = f.originX;
      s.pillX.t = f.pillX; s.pillW.t = f.pillW;
      s.wake();
    });
    ro.observe(contentEl);
    if (barEl) ro.observe(barEl);
    return () => ro.disconnect();
  }, [computeAnchor, fallbackId, paintPopover, syncTargetHeight]);

  const renderedItem = items.find((item) => item.id === renderedTab) ?? items[0];

  useLayoutEffect(syncTargetHeight, [renderedItem?.id, renderedItem?.content, syncTargetHeight]);

  const snapAll = useCallback(() => {
    const s = rt.current;
    snapSp(s.open); snapSp(s.x); snapSp(s.w); snapSp(s.h); snapSp(s.pillX); snapSp(s.pillW);
    paintPopover();
  }, [paintPopover]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) { setContentSettled(true); snapAll(); }
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const s = rt.current;

      if (s.reduced) { snapAll(); lastTs = 0; return; }

      const moving =
        Number(stepSp(s.open, OPEN_K, OPEN_D, dt, 0.002, 0.01)) |
        Number(stepSp(s.x, FRAME_K, FRAME_D, dt, 0.08, 0.3)) |
        Number(stepSp(s.w, FRAME_K, FRAME_D, dt, 0.08, 0.3)) |
        Number(stepSp(s.h, FRAME_K, FRAME_D, dt, 0.08, 0.3)) |
        Number(stepSp(s.pillX, PILL_K, PILL_D, dt, 0.06, 0.25)) |
        Number(stepSp(s.pillW, PILL_K, PILL_D, dt, 0.06, 0.25));

      paintPopover();
      if (moving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    return () => {
      state.wake = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintPopover, snapAll]);

  useEffect(() => {
    if (!activeTab) return;
    const onDocDown = (e: PointerEvent) => {
      if (rt.current.disabled) return;
      const target = e.target as Node | null;
      if (dom.current.root && target && !dom.current.root.contains(target)) {
        rt.current.onInteract?.();
        commitTab(null, false);
      }
    };
    document.addEventListener("pointerdown", onDocDown);
    return () => document.removeEventListener("pointerdown", onDocDown);
  }, [activeTab, commitTab]);

  const isOpen = activeTab !== null;

  return (
    <div
      ref={(el) => { dom.current.root = el; }}
      onKeyDown={(e) => {
        if (disabled || e.key !== "Escape" || rt.current.activeTab === null) return;
        e.preventDefault();
        e.stopPropagation();
        const returnBtn = dom.current.triggers[rt.current.activeTab];
        commitTab(null, true);
        requestAnimationFrame(() => returnBtn?.focus());
      }}
      data-testid="anchored-toolbar-popover"
      data-open={isOpen ? "true" : "false"}
      data-active-tab={activeTab ?? ""}
      className={`relative w-[264px] max-w-full select-none ${className}`}
    >
      <div
        ref={(el) => { dom.current.bar = el; }}
        className="relative z-20 flex h-[36px] w-full items-center justify-between rounded-[14px] bg-[#F3F3F3] pr-[5px] pl-[11px] dark:bg-[#0C0C0C]"
      >
        <div className="flex min-w-0 items-center">
          {brand ?? <span className="truncate text-[12px] leading-none font-medium tracking-[-0.015em] text-[#141414] dark:text-[#EDEDED]">Workspace</span>}
        </div>

        <div className="relative flex items-center gap-[2px]">
          <span
            ref={(el) => { dom.current.pill = el; }}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 z-0 rounded-[9px] bg-[#E2E2E2] opacity-0 dark:bg-[#242424]"
          />

          {items.map((item, idx) => {
            const tabOpen = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => { dom.current.triggers[item.id] = el; }}
                type="button"
                data-testid={`toolbar-trigger-${item.id}`}
                aria-label={item.ariaLabel ?? item.label}
                aria-expanded={tabOpen}
                aria-controls={panelId}
                disabled={disabled}
                onClick={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  rt.current.onInteract?.();
                  commitTab(activeTab === item.id ? null : item.id, true);
                }}
                onKeyDown={(e) => {
                  if (disabled || items.length === 0) return;
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  e.preventDefault();
                  const nextId = items[(idx + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length].id;
                  dom.current.triggers[nextId]?.focus();
                  if (rt.current.activeTab !== null) commitTab(nextId, true);
                }}
                className={`relative z-10 inline-flex h-[26px] w-[28px] items-center justify-center rounded-[9px] transition-[color,background-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/40 motion-reduce:transition-none dark:focus-visible:outline-white/70 ${
                  disabled
                    ? "pointer-events-none"
                    : "cursor-pointer active:scale-[0.94] [@media(hover:hover)]:hover:bg-black/[0.055] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-white/[0.06] dark:[@media(hover:hover)]:hover:text-[#EDEDED]"
                } ${tabOpen ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#9A9A9A]"}`}
              >
                <span className="relative inline-flex items-center justify-center">{item.icon}{item.badge}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={(el) => { dom.current.popover = el; }}
        id={panelId}
        role="region"
        aria-label={renderedItem?.label ?? "Toolbar popover"}
        aria-hidden={!isOpen}
        inert={!isOpen}
        data-testid="floating-popover-window"
        onClick={(e) => { if (!disabled) e.stopPropagation(); }}
        onPointerDown={(e) => { if (!disabled) e.stopPropagation(); }}
        style={{ top: `${PANEL_TOP_OFFSET}px`, left: 0, opacity: 0, pointerEvents: isOpen ? "auto" : "none" }}
        className="absolute z-30 overflow-hidden rounded-[15px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#1C1C1C] dark:shadow-[0_14px_32px_-6px_rgba(0,0,0,0.55)] dark:ring-0"
      >
        <div ref={(el) => { dom.current.content = el; }} className="w-full p-[10px]">
          <div
            className="transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ opacity: contentSettled ? 1 : 0, transform: contentSettled ? "translate(0px, 0)" : `translate(${navDir * 7}px, 0)` }}
          >
            {renderedItem?.content}
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{announcement || liveStatus}</span>
    </div>
  );
}
