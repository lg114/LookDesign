"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

export interface CommandPaletteItem {
  id: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  keywords?: readonly string[];
  children?: readonly CommandPaletteItem[];
  onSelect?: () => void;
  active?: boolean;
}

export interface DrillDownCommandPaletteHandle {
  setQuery: (next: string) => void;
  setActiveIndex: (index: number) => void;
  drillInto: (id: string) => void;
  goBack: () => void;
  triggerActive: () => void;
  reset: () => void;
}

export interface DrillDownCommandPaletteProps {
  items?: readonly CommandPaletteItem[];
  placeholder?: string;
  onSelect?: (item: CommandPaletteItem, path: readonly CommandPaletteItem[]) => void;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<DrillDownCommandPaletteHandle>;
}

const DEFAULT_ITEMS: readonly CommandPaletteItem[] = [
  { id: "open", label: "Open file", shortcut: "⌘O" },
  {
    id: "preferences",
    label: "Preferences",
    children: [
      { id: "compact", label: "Compact density", active: true },
      { id: "relaxed", label: "Relaxed density" },
    ],
  },
  { id: "share", label: "Copy link", shortcut: "⌘C" },
];

const HEADER_H = 38, DIVIDER_H = 1, ROW_H = 30, LIST_PAD_Y = 5, EMPTY_LIST_H = 54;
const HEIGHT_K = 380, HEIGHT_DAMP = 2 * Math.sqrt(HEIGHT_K) * 0.84;
const PILL_K = 460, PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.8;
const SLIDE_K = 400, SLIDE_DAMP = 2 * Math.sqrt(SLIDE_K) * 0.84;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepDt = (now: number, last: number) => (last ? Math.min(0.032, (now - last) / 1000) : 0.016);
const stepSpring = (v: number, vel: number, t: number, k: number, c: number, dt: number): [number, number] => {
  const nv = vel + ((t - v) * k - vel * c) * dt;
  return [v + nv * dt, nv];
};
const listHeightFor = (n: number) => (n > 0 ? n * ROW_H + LIST_PAD_Y * 2 : EMPTY_LIST_H);

function matchesQuery(item: CommandPaletteItem, q: string): boolean {
  if (!q) return true;
  return (
    item.label.toLowerCase().includes(q) ||
    Boolean(item.hint?.toLowerCase().includes(q)) ||
    Boolean(item.keywords?.some((kw) => kw.toLowerCase().includes(q)))
  );
}

function resolvePath(root: readonly CommandPaletteItem[], ids: readonly string[]): CommandPaletteItem[] {
  const resolved: CommandPaletteItem[] = [];
  let level = root;
  for (const id of ids) {
    const match = level.find((item) => item.id === id && item.children?.length);
    if (!match?.children) break;
    resolved.push(match);
    level = match.children;
  }
  return resolved;
}

function CommandRow({
  item, id, active, interactive, onHover, onClick,
}: {
  item: CommandPaletteItem; id?: string; active: boolean; interactive: boolean;
  onHover?: () => void; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const hasChildren = Boolean(item.children?.length);
  return (
    <button
      id={id}
      type="button"
      role={id ? "option" : undefined}
      aria-selected={id ? active : undefined}
      data-testid={id ? `cmd-item-${item.id}` : undefined}
      tabIndex={-1}
      disabled={!interactive}
      onPointerMove={interactive ? onHover : undefined}
      onClick={interactive ? onClick : undefined}
      className={`relative z-10 flex h-[30px] w-full items-center justify-between gap-2 rounded-[8px] px-[9px] text-left transition-colors duration-120 motion-reduce:transition-none ${interactive ? "cursor-pointer" : "pointer-events-none"} ${active ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#4A4A4A] dark:text-[#CFCFCF]"}`}
    >
      <span className="flex min-w-0 items-center gap-[8px]">
        {item.icon && (
          <span aria-hidden="true" className={`inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center transition-colors duration-120 ${active ? "text-[#141414] dark:text-[#F5F5F5]" : "text-[#737373] dark:text-[#8E8E8E]"}`}>
            {item.icon}
          </span>
        )}
        <span className="truncate text-[12.5px] leading-none font-medium tracking-[-0.01em]">{item.label}</span>
      </span>
      <span className="flex shrink-0 items-center gap-[6px]">
        {hasChildren ? (
          <>
            {item.hint && <span className="text-[10.5px] leading-none text-[#737373] dark:text-[#848484]">{item.hint}</span>}
            <ChevronRight aria-hidden="true" className={`h-[13px] w-[13px] transition-transform duration-150 ${active ? "translate-x-[1px] text-[#333333] dark:text-[#C8C8C8]" : "text-[#9A9A9A] dark:text-[#6E6E6E]"}`} strokeWidth={1.9} />
          </>
        ) : (
          <>
            {item.active && <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />}
            {item.shortcut ? (
              <kbd className="rounded-[5px] bg-black/[0.06] px-[4.5px] py-[2.5px] font-sans text-[10px] leading-none font-medium text-[#666666] dark:bg-white/[0.07] dark:text-[#9A9A9A]">{item.shortcut}</kbd>
            ) : item.hint ? (
              <span className="text-[10.5px] leading-none text-[#737373] dark:text-[#848484]">{item.hint}</span>
            ) : null}
          </>
        )}
      </span>
    </button>
  );
}

interface ExitSnapshot { items: readonly CommandPaletteItem[]; activeIndex: number; direction: 1 | -1; }

export function DrillDownCommandPalette({
  items = DEFAULT_ITEMS,
  placeholder = "Type a command…",
  onSelect,
  emptyMessage = "No matching commands",
  disabled = false,
  className = "",
  ref,
}: DrillDownCommandPaletteProps) {
  const listboxId = useId();
  const [pathIds, setPathIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [exitSnap, setExitSnap] = useState<ExitSnapshot | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const domRef = useRef({
    shell: null as HTMLDivElement | null,
    enterLayer: null as HTMLDivElement | null,
    exitLayer: null as HTMLDivElement | null,
    pill: null as HTMLSpanElement | null,
    input: null as HTMLInputElement | null,
  });

  const resolvedPath = useMemo(() => resolvePath(items, pathIds), [items, pathIds]);
  const parentItem = resolvedPath[resolvedPath.length - 1] ?? null;
  const currentLevel = useMemo(() => (parentItem?.children ? parentItem.children : items), [parentItem, items]);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems = useMemo(() => currentLevel.filter((i) => matchesQuery(i, normalizedQuery)), [currentLevel, normalizedQuery]);
  const safeActiveIndex = filteredItems.length === 0 ? -1 : clamp(activeIndex, 0, filteredItems.length - 1);
  const targetShellH = HEADER_H + DIVIDER_H + listHeightFor(filteredItems.length);

  const stateRef = useRef({
    reduced: false, onSelect, wake: () => {}, items, pathIds, query,
    activeIndex: safeActiveIndex, filtered: filteredItems,
  });

  const phys = useRef({
    h: targetShellH, hVel: 0, hTarget: targetShellH,
    pillY: LIST_PAD_Y, pillVel: 0, pillTargetY: LIST_PAD_Y, pillOp: filteredItems.length > 0 ? 1 : 0,
    slideProgress: 1, slideVel: 0, slideDir: 1 as 1 | -1, hasExit: false,
  });

  useEffect(() => {
    Object.assign(stateRef.current, { onSelect, items, pathIds, query, activeIndex: safeActiveIndex, filtered: filteredItems });
  }, [onSelect, items, pathIds, query, safeActiveIndex, filteredItems]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintAll = useCallback(() => {
    const p = phys.current;
    const d = domRef.current;
    if (d.shell) d.shell.style.height = `${Math.max(HEADER_H + DIVIDER_H + 40, p.h).toFixed(2)}px`;
    if (d.pill) {
      d.pill.style.transform = `translate(0, ${p.pillY.toFixed(2)}px)`;
      d.pill.style.opacity = clamp(p.pillOp, 0, 1).toFixed(3);
    }

    const t = Math.min(clamp(p.slideProgress, 0, 1.04), 1);
    const inv = Math.max(0, 1 - t);
    const dir = p.slideDir;

    if (d.enterLayer) {
      if (p.hasExit) {
        d.enterLayer.style.transform = `translate(${(dir === 1 ? inv * 24 : inv * -20).toFixed(2)}px, 0) scale(${(dir === 1 ? 1 : 0.968 + t * 0.032).toFixed(4)})`;
        d.enterLayer.style.opacity = clamp(0.18 + t * 0.82, 0, 1).toFixed(3);
      } else {
        d.enterLayer.style.transform = "translate(0, 0) scale(1)";
        d.enterLayer.style.opacity = "1";
      }
    }
    if (d.exitLayer) {
      d.exitLayer.style.transform = `translate(${(dir === 1 ? -t * 20 : t * 24).toFixed(2)}px, 0) scale(${(dir === 1 ? 1 - t * 0.032 : 1).toFixed(4)})`;
      d.exitLayer.style.opacity = clamp(1 - t * 1.15, 0, 1).toFixed(3);
    }
  }, []);

  const snapAll = useCallback(() => {
    const p = phys.current;
    p.h = p.hTarget; p.hVel = 0; p.pillY = p.pillTargetY; p.pillVel = 0;
    p.slideProgress = 1; p.slideVel = 0; p.hasExit = false;
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    stateRef.current.reduced = reducedMotion;
    if (reducedMotion) { setExitSnap(null); snapAll(); }
  }, [reducedMotion, snapAll]);

  useEffect(() => {
    const p = phys.current;
    p.hTarget = targetShellH;
    p.pillTargetY = LIST_PAD_Y + Math.max(0, safeActiveIndex) * ROW_H;
    p.pillOp = filteredItems.length > 0 ? 1 : 0;
    if (stateRef.current.reduced) snapAll();
    else stateRef.current.wake();
  }, [targetShellH, safeActiveIndex, filteredItems.length, snapAll]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      if (stateRef.current.reduced) { snapAll(); setExitSnap(null); lastTs = 0; return; }

      const p = phys.current;
      let moving = false;

      [p.h, p.hVel] = stepSpring(p.h, p.hVel, p.hTarget, HEIGHT_K, HEIGHT_DAMP, dt);
      if (Math.abs(p.hTarget - p.h) < 0.12 && Math.abs(p.hVel) < 0.6) { p.h = p.hTarget; p.hVel = 0; }
      else moving = true;

      [p.pillY, p.pillVel] = stepSpring(p.pillY, p.pillVel, p.pillTargetY, PILL_K, PILL_DAMP, dt);
      if (Math.abs(p.pillTargetY - p.pillY) < 0.12 && Math.abs(p.pillVel) < 0.6) { p.pillY = p.pillTargetY; p.pillVel = 0; }
      else moving = true;

      if (p.hasExit) {
        [p.slideProgress, p.slideVel] = stepSpring(p.slideProgress, p.slideVel, 1, SLIDE_K, SLIDE_DAMP, dt);
        if ((p.slideProgress >= 0.96 && Math.abs(p.slideVel) < 0.25) || (Math.abs(1 - p.slideProgress) < 0.012 && Math.abs(p.slideVel) < 0.08)) {
          p.slideProgress = 1; p.slideVel = 0; p.hasExit = false; setExitSnap(null);
        } else moving = true;
      }

      paintAll();
      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const sr = stateRef.current;
    sr.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); }
    };
    return () => { sr.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, [paintAll, snapAll]);

  const startSlide = useCallback((snapshot: readonly CommandPaletteItem[], prevIdx: number, direction: 1 | -1) => {
    const p = phys.current;
    p.pillY = LIST_PAD_Y; p.pillVel = 0; p.pillTargetY = LIST_PAD_Y;
    if (stateRef.current.reduced) {
      setExitSnap(null); p.hasExit = false; p.slideProgress = 1; p.slideVel = 0; return;
    }
    p.slideDir = direction; p.slideProgress = 0; p.slideVel = 0; p.hasExit = true;
    setExitSnap({ items: snapshot, activeIndex: prevIdx, direction });
    stateRef.current.wake();
  }, []);

  const executeItem = useCallback((item: CommandPaletteItem) => {
    const s = stateRef.current;
    if (item.children?.length) {
      startSlide(s.filtered, s.activeIndex, 1);
      setPathIds((prev) => [...prev, item.id]);
      setQuery(""); setActiveIndex(0); setLiveStatus(`Opened ${item.label}`);
      return;
    }
    item.onSelect?.();
    s.onSelect?.(item, [...resolvePath(s.items, s.pathIds), item]);
    setLiveStatus(`${item.label} selected`);
  }, [startSlide]);

  const goBack = useCallback(() => {
    const s = stateRef.current;
    if (s.pathIds.length === 0) return;
    const prevParentId = s.pathIds[s.pathIds.length - 1];
    const nextPathIds = s.pathIds.slice(0, -1);
    const parentList = nextPathIds.length === 0 ? s.items : (resolvePath(s.items, nextPathIds).at(-1)?.children ?? s.items);
    const restoreIdx = Math.max(0, parentList.findIndex((i) => i.id === prevParentId));

    startSlide(s.filtered, s.activeIndex, -1);
    setPathIds(nextPathIds); setQuery(""); setActiveIndex(restoreIdx);
    phys.current.pillY = phys.current.pillTargetY = LIST_PAD_Y + restoreIdx * ROW_H;
    setLiveStatus(nextPathIds.length === 0 ? "Returned to root menu" : "Returned to parent menu");
  }, [startSlide]);

  useImperativeHandle(
    ref,
    () => ({
      setQuery: (next) => { setQuery(next); setActiveIndex(0); },
      setActiveIndex,
      drillInto: (id) => { const t = stateRef.current.filtered.find((i) => i.id === id); if (t) executeItem(t); },
      goBack,
      triggerActive: () => { const t = stateRef.current.filtered[stateRef.current.activeIndex]; if (t) executeItem(t); },
      reset: () => {
        setExitSnap(null); setPathIds([]); setQuery(""); setActiveIndex(0); setLiveStatus("");
        const p = phys.current;
        p.hasExit = false; p.slideProgress = 1; p.slideVel = 0; p.pillY = p.pillTargetY = LIST_PAD_Y; p.pillVel = 0;
        p.hTarget = HEADER_H + DIVIDER_H + listHeightFor(stateRef.current.items.length);
        snapAll();
      },
    }),
    [executeItem, goBack, snapAll]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const s = stateRef.current;
    const n = s.filtered.length;
    if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); if (n > 0) setActiveIndex((i) => (i + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); if (n > 0) setActiveIndex((i) => (i - 1 + n) % n); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); const t = s.filtered[s.activeIndex]; if (t) executeItem(t); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (s.query) { setQuery(""); setActiveIndex(0); } else if (s.pathIds.length > 0) goBack(); }
    else if (e.key === "Backspace" && s.query === "" && s.pathIds.length > 0) { e.preventDefault(); e.stopPropagation(); goBack(); }
  };

  const activeOptionId = safeActiveIndex >= 0 && filteredItems[safeActiveIndex] ? `${listboxId}-${filteredItems[safeActiveIndex].id}` : undefined;

  return (
    <div ref={(el) => { domRef.current.shell = el; }} data-testid="command-palette" data-depth={resolvedPath.length} className={`relative flex w-[258px] max-w-full flex-col overflow-hidden rounded-[16px] bg-[#F4F4F4] select-none dark:bg-[#1F1F1F] ${className}`}>
      <div className="flex h-[38px] shrink-0 items-center gap-[6px] px-[10px]">
        {parentItem ? (
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => { e.stopPropagation(); goBack(); domRef.current.input?.focus(); }}
            data-testid="command-palette-back"
            aria-label={`Back from ${parentItem.label}`}
            className={`inline-flex h-[22px] shrink-0 items-center gap-[2px] rounded-[6px] bg-black/[0.06] pr-[6px] pl-[3px] text-[11px] leading-none font-medium text-[#222222] transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-[#E5E5E5] dark:focus-visible:outline-white/55 dark:[@media(hover:hover)]:hover:bg-white/[0.13] ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
          >
            <ChevronLeft className="h-[12px] w-[12px] text-[#666666] dark:text-[#B5B5B5]" strokeWidth={2.2} aria-hidden="true" />
            <span className="max-w-[78px] truncate">{parentItem.label}</span>
          </button>
        ) : (
          <Search className="h-[13.5px] w-[13.5px] shrink-0 text-[#737373] dark:text-[#868686]" strokeWidth={2} aria-hidden="true" />
        )}

        <input
          ref={(el) => { domRef.current.input = el; }}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-label={parentItem ? `Filter ${parentItem.label}` : "Search commands"}
          data-testid="command-palette-input"
          value={query}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          placeholder={parentItem ? "Filter…" : placeholder}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent text-[12.5px] leading-none tracking-[-0.01em] text-[#141414] outline-none select-text placeholder:text-[#8A8A8A] dark:text-[#FAFAFA] dark:placeholder:text-[#787878]"
        />

        <kbd aria-hidden="true" className="shrink-0 rounded-[5px] bg-black/[0.06] px-[5px] py-[2.5px] font-sans text-[9.5px] leading-none font-medium text-[#666666] dark:bg-white/[0.06] dark:text-[#8C8C8C]">
          {parentItem || query ? "Esc" : "⌘K"}
        </kbd>
      </div>

      <div aria-hidden="true" className="h-px w-full shrink-0 bg-black/[0.07] dark:bg-white/[0.06]" />

      <div className="relative flex-1 overflow-hidden">
        {exitSnap && (
          <div ref={(el) => { domRef.current.exitLayer = el; }} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 px-[5px] py-[5px]">
            {exitSnap.items.map((item, idx) => (
              <div key={item.id} className={idx === exitSnap.activeIndex ? "rounded-[8px] bg-black/[0.06] dark:bg-white/[0.075]" : ""}>
                <CommandRow item={item} active={idx === exitSnap.activeIndex} interactive={false} />
              </div>
            ))}
          </div>
        )}

        <div ref={(el) => { domRef.current.enterLayer = el; }} id={listboxId} role="listbox" aria-label={parentItem ? parentItem.label : "Commands"} className="relative px-[5px] py-[5px]">
          <span ref={(el) => { domRef.current.pill = el; }} aria-hidden="true" className="pointer-events-none absolute inset-x-[5px] top-0 h-[30px] rounded-[8px] bg-black/[0.065] dark:bg-white/[0.085]" />
          {filteredItems.length === 0 ? (
            <div className="flex h-[44px] items-center justify-center text-[11.5px] leading-none text-[#737373] dark:text-[#7E7E7E]">{emptyMessage}</div>
          ) : (
            filteredItems.map((item, idx) => (
              <CommandRow
                key={item.id}
                id={`${listboxId}-${item.id}`}
                item={item}
                active={idx === safeActiveIndex}
                interactive={!disabled}
                onHover={() => { if (idx !== stateRef.current.activeIndex) setActiveIndex(idx); }}
                onClick={(e) => { e.stopPropagation(); setActiveIndex(idx); executeItem(item); domRef.current.input?.focus(); }}
              />
            ))
          )}
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
