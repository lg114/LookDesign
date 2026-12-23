"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

export interface CommandPaletteItem {
  id: string;
  label: string;
  /** Optional short secondary metadata shown on the right. */
  hint?: string;
  /** Optional icon node rendered inside a 14×14 leading slot. */
  icon?: React.ReactNode;
  /** Optional keyboard shortcut hint rendered on leaf actions (e.g. `"⌘C"`). */
  shortcut?: string;
  /** Extra search terms matched during filtering. */
  keywords?: readonly string[];
  /** Nested submenu items; selecting drills into the child level. */
  children?: readonly CommandPaletteItem[];
  /** Optional leaf execution callback. */
  onSelect?: () => void;
  /** Mark a leaf item as currently active (shows a quiet status dot). */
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
  /** Arbitrary nested command tree rendered across push/pop drill-down levels. */
  items?: readonly CommandPaletteItem[];
  /** Placeholder text for the root search input. */
  placeholder?: string;
  /** Fired whenever a leaf command is executed. */
  onSelect?: (item: CommandPaletteItem, path: readonly CommandPaletteItem[]) => void;
  /** Empty filter state message (default `"No matching commands"`). */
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

const HEADER_H = 38;
const DIVIDER_H = 1;
const ROW_H = 30;
const LIST_PAD_Y = 5;
const EMPTY_LIST_H = 54;

const HEIGHT_K = 380;
const HEIGHT_DAMP = 2 * Math.sqrt(HEIGHT_K) * 0.84;
const PILL_K = 460;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.8;
const SLIDE_K = 400;
const SLIDE_DAMP = 2 * Math.sqrt(SLIDE_K) * 0.84;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  val: number,
  vel: number,
  target: number,
  k: number,
  damp: number,
  dt: number
): [number, number] {
  const nextVel = vel + ((target - val) * k - vel * damp) * dt;
  return [val + nextVel * dt, nextVel];
}

function listHeightFor(count: number): number {
  return count > 0 ? count * ROW_H + LIST_PAD_Y * 2 : EMPTY_LIST_H;
}

function matchesQuery(item: CommandPaletteItem, q: string): boolean {
  if (!q) return true;
  if (item.label.toLowerCase().includes(q)) return true;
  if (item.hint && item.hint.toLowerCase().includes(q)) return true;
  if (item.keywords && item.keywords.some((kw) => kw.toLowerCase().includes(q))) return true;
  return false;
}

function resolvePath(
  root: readonly CommandPaletteItem[],
  ids: readonly string[]
): CommandPaletteItem[] {
  const resolved: CommandPaletteItem[] = [];
  let level = root;
  for (const id of ids) {
    const match = level.find((item) => item.id === id && item.children && item.children.length > 0);
    if (!match || !match.children) break;
    resolved.push(match);
    level = match.children;
  }
  return resolved;
}

function CommandRow({
  item,
  id,
  active,
  interactive,
  onHover,
  onClick,
}: {
  item: CommandPaletteItem;
  id?: string;
  active: boolean;
  interactive: boolean;
  onHover?: () => void;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const hasChildren = Boolean(item.children && item.children.length > 0);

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
      className={`relative z-10 flex h-[30px] w-full items-center justify-between gap-2 rounded-[8px] px-[9px] text-left transition-colors duration-120 motion-reduce:transition-none ${
        interactive ? "cursor-pointer" : "pointer-events-none"
      } ${active ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#4A4A4A] dark:text-[#CFCFCF]"}`}
    >
      <span className="flex min-w-0 items-center gap-[8px]">
        {item.icon ? (
          <span
            aria-hidden="true"
            className={`inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center transition-colors duration-120 ${
              active ? "text-[#141414] dark:text-[#F5F5F5]" : "text-[#737373] dark:text-[#8E8E8E]"
            }`}
          >
            {item.icon}
          </span>
        ) : null}
        <span className="truncate text-[12.5px] leading-none font-medium tracking-[-0.01em]">
          {item.label}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-[6px]">
        {hasChildren ? (
          <>
            {item.hint ? (
              <span className="text-[10.5px] leading-none text-[#737373] dark:text-[#848484]">{item.hint}</span>
            ) : null}
            <ChevronRight
              aria-hidden="true"
              className={`h-[13px] w-[13px] transition-transform duration-150 ${
                active ? "translate-x-[1px] text-[#333333] dark:text-[#C8C8C8]" : "text-[#9A9A9A] dark:text-[#6E6E6E]"
              }`}
              strokeWidth={1.9}
            />
          </>
        ) : (
          <>
            {item.active ? (
              <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
            ) : null}
            {item.shortcut ? (
              <kbd className="rounded-[5px] bg-black/[0.06] px-[4.5px] py-[2.5px] font-sans text-[10px] leading-none font-medium text-[#666666] dark:bg-white/[0.07] dark:text-[#9A9A9A]">
                {item.shortcut}
              </kbd>
            ) : item.hint ? (
              <span className="text-[10.5px] leading-none text-[#737373] dark:text-[#848484]">{item.hint}</span>
            ) : null}
          </>
        )}
      </span>
    </button>
  );
}

interface ExitSnapshot {
  items: readonly CommandPaletteItem[];
  activeIndex: number;
  direction: 1 | -1;
}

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

  const shellRef = useRef<HTMLDivElement | null>(null);
  const listViewportRef = useRef<HTMLDivElement | null>(null);
  const enterLayerRef = useRef<HTMLDivElement | null>(null);
  const exitLayerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const reducedRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  const wakeRef = useRef<() => void>(() => {});
  const itemsRef = useRef(items);
  const pathIdsRef = useRef(pathIds);
  const queryRef = useRef(query);
  const activeIndexRef = useRef(activeIndex);
  const filteredRef = useRef<CommandPaletteItem[]>([]);

  const resolvedPath = useMemo(() => resolvePath(items, pathIds), [items, pathIds]);
  const parentItem = resolvedPath[resolvedPath.length - 1] ?? null;
  const currentLevel = useMemo(
    () => (parentItem?.children ? parentItem.children : items),
    [parentItem, items]
  );

  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems = useMemo(
    () => currentLevel.filter((item) => matchesQuery(item, normalizedQuery)),
    [currentLevel, normalizedQuery]
  );
  const safeActiveIndex =
    filteredItems.length === 0 ? -1 : clamp(activeIndex, 0, filteredItems.length - 1);

  const targetListH = listHeightFor(filteredItems.length);
  const targetShellH = HEADER_H + DIVIDER_H + targetListH;

  const phys = useRef({
    h: targetShellH,
    hVel: 0,
    hTarget: targetShellH,
    pillY: LIST_PAD_Y,
    pillVel: 0,
    pillTargetY: LIST_PAD_Y,
    pillOp: filteredItems.length > 0 ? 1 : 0,
    slideProgress: 1,
    slideVel: 0,
    slideDir: 1 as 1 | -1,
    hasExit: false,
  });

  useEffect(() => {
    onSelectRef.current = onSelect;
    itemsRef.current = items;
    pathIdsRef.current = pathIds;
    queryRef.current = query;
    activeIndexRef.current = safeActiveIndex;
    filteredRef.current = filteredItems;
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

    if (shellRef.current) {
      shellRef.current.style.height = `${Math.max(HEADER_H + DIVIDER_H + 40, p.h).toFixed(2)}px`;
    }

    if (pillRef.current) {
      pillRef.current.style.transform = `translate(0, ${p.pillY.toFixed(2)}px)`;
      pillRef.current.style.opacity = clamp(p.pillOp, 0, 1).toFixed(3);
    }

    const t = clamp(p.slideProgress, 0, 1.04);
    const inv = Math.max(0, 1 - Math.min(t, 1));
    const dir = p.slideDir;

    if (enterLayerRef.current) {
      if (p.hasExit) {
        const enterX = dir === 1 ? inv * 24 : inv * -20;
        const enterScale = dir === 1 ? 1 : 0.968 + Math.min(t, 1) * 0.032;
        enterLayerRef.current.style.transform = `translate(${enterX.toFixed(2)}px, 0) scale(${enterScale.toFixed(4)})`;
        enterLayerRef.current.style.opacity = clamp(0.18 + Math.min(t, 1) * 0.82, 0, 1).toFixed(3);
      } else {
        enterLayerRef.current.style.transform = "translate(0, 0) scale(1)";
        enterLayerRef.current.style.opacity = "1";
      }
    }

    if (exitLayerRef.current) {
      const exitX = dir === 1 ? -Math.min(t, 1) * 20 : Math.min(t, 1) * 24;
      const exitScale = dir === 1 ? 1 - Math.min(t, 1) * 0.032 : 1;
      exitLayerRef.current.style.transform = `translate(${exitX.toFixed(2)}px, 0) scale(${exitScale.toFixed(4)})`;
      exitLayerRef.current.style.opacity = clamp(1 - Math.min(t, 1) * 1.15, 0, 1).toFixed(3);
    }
  }, []);

  const snapAll = useCallback(() => {
    const p = phys.current;
    p.h = p.hTarget;
    p.hVel = 0;
    p.pillY = p.pillTargetY;
    p.pillVel = 0;
    p.slideProgress = 1;
    p.slideVel = 0;
    p.hasExit = false;
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      setExitSnap(null);
      snapAll();
    }
  }, [reducedMotion, snapAll]);

  useEffect(() => {
    const p = phys.current;
    p.hTarget = targetShellH;
    p.pillTargetY = LIST_PAD_Y + Math.max(0, safeActiveIndex) * ROW_H;
    p.pillOp = filteredItems.length > 0 ? 1 : 0;

    if (reducedRef.current) {
      snapAll();
    } else {
      wakeRef.current();
    }
  }, [targetShellH, safeActiveIndex, filteredItems.length, snapAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        snapAll();
        setExitSnap(null);
        lastTs = 0;
        return;
      }

      let moving = false;

      [p.h, p.hVel] = stepSpring(p.h, p.hVel, p.hTarget, HEIGHT_K, HEIGHT_DAMP, dt);
      if (Math.abs(p.hTarget - p.h) < 0.12 && Math.abs(p.hVel) < 0.6) {
        p.h = p.hTarget;
        p.hVel = 0;
      } else {
        moving = true;
      }

      [p.pillY, p.pillVel] = stepSpring(p.pillY, p.pillVel, p.pillTargetY, PILL_K, PILL_DAMP, dt);
      if (Math.abs(p.pillTargetY - p.pillY) < 0.12 && Math.abs(p.pillVel) < 0.6) {
        p.pillY = p.pillTargetY;
        p.pillVel = 0;
      } else {
        moving = true;
      }

      if (p.hasExit) {
        [p.slideProgress, p.slideVel] = stepSpring(
          p.slideProgress,
          p.slideVel,
          1,
          SLIDE_K,
          SLIDE_DAMP,
          dt
        );
        if (
          (p.slideProgress >= 0.96 && Math.abs(p.slideVel) < 0.25) ||
          (Math.abs(1 - p.slideProgress) < 0.012 && Math.abs(p.slideVel) < 0.08)
        ) {
          p.slideProgress = 1;
          p.slideVel = 0;
          p.hasExit = false;
          setExitSnap(null);
        } else {
          moving = true;
        }
      }

      paintAll();

      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paintAll, snapAll]);

  const startSlide = useCallback((snapshot: readonly CommandPaletteItem[], prevIdx: number, direction: 1 | -1) => {
    const p = phys.current;
    p.pillY = LIST_PAD_Y;
    p.pillVel = 0;
    p.pillTargetY = LIST_PAD_Y;
    if (reducedRef.current) {
      setExitSnap(null);
      p.hasExit = false;
      p.slideProgress = 1;
      p.slideVel = 0;
      return;
    }
    p.slideDir = direction;
    p.slideProgress = 0;
    p.slideVel = 0;
    p.hasExit = true;
    setExitSnap({ items: snapshot, activeIndex: prevIdx, direction });
    wakeRef.current();
  }, []);

  const executeItem = useCallback(
    (item: CommandPaletteItem) => {
      const currentFiltered = filteredRef.current;
      const currentIdx = activeIndexRef.current;

      if (item.children && item.children.length > 0) {
        startSlide(currentFiltered, currentIdx, 1);
        setPathIds((prev) => [...prev, item.id]);
        setQuery("");
        setActiveIndex(0);
        setLiveStatus(`Opened ${item.label}`);
        return;
      }

      const fullPath = [...resolvePath(itemsRef.current, pathIdsRef.current), item];
      item.onSelect?.();
      onSelectRef.current?.(item, fullPath);
      setLiveStatus(`${item.label} selected`);
    },
    [startSlide]
  );

  const goBack = useCallback(() => {
    if (pathIdsRef.current.length === 0) return;
    const currentFiltered = filteredRef.current;
    const currentIdx = activeIndexRef.current;
    const prevParentId = pathIdsRef.current[pathIdsRef.current.length - 1];
    const nextPathIds = pathIdsRef.current.slice(0, -1);
    const parentLevelList =
      nextPathIds.length === 0
        ? itemsRef.current
        : (resolvePath(itemsRef.current, nextPathIds).at(-1)?.children ?? itemsRef.current);
    const restoreIdx = Math.max(
      0,
      parentLevelList.findIndex((i) => i.id === prevParentId)
    );

    startSlide(currentFiltered, currentIdx, -1);
    setPathIds(nextPathIds);
    setQuery("");
    setActiveIndex(restoreIdx);
    const p = phys.current;
    p.pillY = LIST_PAD_Y + restoreIdx * ROW_H;
    p.pillTargetY = p.pillY;
    setLiveStatus(nextPathIds.length === 0 ? "Returned to root menu" : "Returned to parent menu");
  }, [startSlide]);

  useImperativeHandle(
    ref,
    () => ({
      setQuery: (next: string) => {
        setQuery(next);
        setActiveIndex(0);
      },
      setActiveIndex: (index: number) => {
        setActiveIndex(index);
      },
      drillInto: (id: string) => {
        const target = filteredRef.current.find((item) => item.id === id);
        if (target) executeItem(target);
      },
      goBack,
      triggerActive: () => {
        const target = filteredRef.current[activeIndexRef.current];
        if (target) executeItem(target);
      },
      reset: () => {
        setExitSnap(null);
        setPathIds([]);
        setQuery("");
        setActiveIndex(0);
        setLiveStatus("");
        const p = phys.current;
        p.hasExit = false;
        p.slideProgress = 1;
        p.slideVel = 0;
        p.pillY = LIST_PAD_Y;
        p.pillVel = 0;
        p.pillTargetY = LIST_PAD_Y;
        p.hTarget = HEADER_H + DIVIDER_H + listHeightFor(itemsRef.current.length);
        snapAll();
      },
    }),
    [executeItem, goBack, snapAll]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const list = filteredRef.current;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (list.length > 0) setActiveIndex((prev) => (prev + 1) % list.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (list.length > 0) setActiveIndex((prev) => (prev - 1 + list.length) % list.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      const target = list[activeIndexRef.current];
      if (target) executeItem(target);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (queryRef.current) {
        setQuery("");
        setActiveIndex(0);
      } else if (pathIdsRef.current.length > 0) {
        goBack();
      }
    } else if (e.key === "Backspace" && queryRef.current === "" && pathIdsRef.current.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      goBack();
    }
  };

  const activeItem = safeActiveIndex >= 0 ? filteredItems[safeActiveIndex] : null;
  const activeOptionId = activeItem ? `${listboxId}-${activeItem.id}` : undefined;

  return (
    <div
      ref={shellRef}
      data-testid="command-palette"
      data-depth={resolvedPath.length}
      className={`relative flex w-[258px] max-w-full flex-col overflow-hidden rounded-[16px] bg-[#F4F4F4] select-none dark:bg-[#1F1F1F] ${className}`}
    >
      {/* Header input row */}
      <div className="flex h-[38px] shrink-0 items-center gap-[6px] px-[10px]">
        {parentItem ? (
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              goBack();
              inputRef.current?.focus();
            }}
            data-testid="command-palette-back"
            aria-label={`Back from ${parentItem.label}`}
            className={`inline-flex h-[22px] shrink-0 items-center gap-[2px] rounded-[6px] bg-black/[0.06] pr-[6px] pl-[3px] text-[11px] leading-none font-medium text-[#222222] transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-[#E5E5E5] dark:focus-visible:outline-white/55 dark:[@media(hover:hover)]:hover:bg-white/[0.13] ${
              disabled ? "pointer-events-none" : "cursor-pointer"
            }`}
          >
            <ChevronLeft className="h-[12px] w-[12px] text-[#666666] dark:text-[#B5B5B5]" strokeWidth={2.2} aria-hidden="true" />
            <span className="max-w-[78px] truncate">{parentItem.label}</span>
          </button>
        ) : (
          <Search
            className="h-[13.5px] w-[13.5px] shrink-0 text-[#737373] dark:text-[#868686]"
            strokeWidth={2}
            aria-hidden="true"
          />
        )}

        <input
          ref={inputRef}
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
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="min-w-0 flex-1 bg-transparent text-[12.5px] leading-none tracking-[-0.01em] text-[#141414] outline-none select-text placeholder:text-[#8A8A8A] dark:text-[#FAFAFA] dark:placeholder:text-[#787878]"
        />

        <kbd
          aria-hidden="true"
          className="shrink-0 rounded-[5px] bg-black/[0.06] px-[5px] py-[2.5px] font-sans text-[9.5px] leading-none font-medium text-[#666666] dark:bg-white/[0.06] dark:text-[#8C8C8C]"
        >
          {parentItem || query ? "Esc" : "⌘K"}
        </kbd>
      </div>

      {/* Subtle hairline divider */}
      <div aria-hidden="true" className="h-px w-full shrink-0 bg-black/[0.07] dark:bg-white/[0.06]" />

      {/* Spring-resized push/pop list viewport */}
      <div ref={listViewportRef} className="relative flex-1 overflow-hidden">
        {exitSnap ? (
          <div
            ref={exitLayerRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 px-[5px] py-[5px]"
          >
            {exitSnap.items.map((item, idx) => (
              <div
                key={item.id}
                className={idx === exitSnap.activeIndex ? "rounded-[8px] bg-black/[0.06] dark:bg-white/[0.075]" : ""}
              >
                <CommandRow
                  item={item}
                  active={idx === exitSnap.activeIndex}
                  interactive={false}
                />
              </div>
            ))}
          </div>
        ) : null}

        <div
          ref={enterLayerRef}
          id={listboxId}
          role="listbox"
          aria-label={parentItem ? parentItem.label : "Commands"}
          className="relative px-[5px] py-[5px]"
        >
          {/* Shared 2nd-order spring active highlight pill */}
          <span
            ref={pillRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[5px] top-0 h-[30px] rounded-[8px] bg-black/[0.065] dark:bg-white/[0.085]"
          />

          {filteredItems.length === 0 ? (
            <div className="flex h-[44px] items-center justify-center text-[11.5px] leading-none text-[#737373] dark:text-[#7E7E7E]">
              {emptyMessage}
            </div>
          ) : (
            filteredItems.map((item, idx) => (
              <CommandRow
                key={item.id}
                id={`${listboxId}-${item.id}`}
                item={item}
                active={idx === safeActiveIndex}
                interactive={!disabled}
                onHover={() => {
                  if (idx !== activeIndexRef.current) setActiveIndex(idx);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                  executeItem(item);
                  inputRef.current?.focus();
                }}
              />
            ))
          )}
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
