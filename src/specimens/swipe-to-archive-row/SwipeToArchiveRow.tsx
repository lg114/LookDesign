"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Archive, RotateCcw } from "lucide-react";

export interface SwipeArchiveItem {
  id: string;
  sender: string;
  preview: string;
  initials: string;
}

export interface SwipeToArchiveRowHandle {
  beginDemoPull: (idx: number) => void;
  setDemoPullX: (idx: number, x: number) => void;
  archive: (idx: number, announce?: boolean, initialVelX?: number) => void;
  restoreLast: (announce?: boolean) => void;
  reset: () => void;
}

export interface SwipeToArchiveRowProps {
  items?: readonly SwipeArchiveItem[];
  onArchive?: (item: SwipeArchiveItem) => void;
  onRestore?: (item: SwipeArchiveItem) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<SwipeToArchiveRowHandle>;
}

const DEFAULT_ITEMS: readonly SwipeArchiveItem[] = [
  { id: "maya", sender: "Maya Lin", preview: "Updated spring curves for v2", initials: "ML" },
  { id: "linear", sender: "Linear", preview: "Motion tokens ready to ship", initials: "LN" },
  { id: "alex", sender: "Alex Chen", preview: "Can we tighten the card gap?", initials: "AC" },
];

const ROW_H = 50;
const ROW_GAP = 6;
const PILL_GAP = 6;
const PILL_DOCK_W = 52;
const PEEK_X = -(PILL_DOCK_W + PILL_GAP);
const ARM_THRESHOLD = 112;
const DISARM_THRESHOLD = 96;
const FLICK_VELOCITY = -620;
const ICON_SIZE = 14;
const ARMED_CONTENT_W = 64;

interface RowPhysics {
  x: number;
  xVel: number;
  targetX: number;
  open: number;
  openVel: number;
  targetOpen: number;
  leap: number;
  leapVel: number;
  targetLeap: number;
  iconScale: number;
  iconScaleVel: number;
  armed: boolean;
  docked: boolean;
  archived: boolean;
  dragging: boolean;
}

function createRowPhysics(): RowPhysics {
  return {
    x: 0,
    xVel: 0,
    targetX: 0,
    open: 1,
    openVel: 0,
    targetOpen: 1,
    leap: 0,
    leapVel: 0,
    targetLeap: 0,
    iconScale: 1,
    iconScaleVel: 0,
    armed: false,
    docked: false,
    archived: false,
    dragging: false,
  };
}

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function mixArchiveBg(leap: number): string {
  const pct = (clamp(leap, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--archive-armed) ${pct}%, var(--archive-idle))`;
}

export function SwipeToArchiveRow({
  items = DEFAULT_ITEMS,
  onArchive,
  onRestore,
  disabled = false,
  className = "w-[266px] max-w-full",
  ref,
}: SwipeToArchiveRowProps) {
  const count = items.length;
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const contentRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const iconRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const itemsRef = useRef(items);
  const onArchiveRef = useRef(onArchive);
  const onRestoreRef = useRef(onRestore);
  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);

  const rowsRef = useRef<RowPhysics[]>(items.map(() => createRowPhysics()));
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  const [archivedOrder, setArchivedOrder] = useState<number[]>([]);
  const [dockedIndex, setDockedIndex] = useState<number | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const archivedOrderRef = useRef<number[]>(archivedOrder);

  const dragRef = useRef({
    active: false,
    rowIndex: -1,
    pointerId: -1,
    startX: 0,
    startY: 0,
    baseX: 0,
    lastX: 0,
    lastTs: 0,
    velX: 0,
    lockedAxis: "" as "" | "x" | "y",
    moved: false,
  });

  useEffect(() => {
    itemsRef.current = items;
    onArchiveRef.current = onArchive;
    onRestoreRef.current = onRestore;
    disabledRef.current = disabled;
  }, [items, onArchive, onRestore, disabled]);

  useEffect(() => {
    archivedOrderRef.current = archivedOrder;
  }, [archivedOrder]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paintRow = useCallback((idx: number) => {
    const r = rowsRef.current[idx];
    if (!r) return;
    const total = itemsRef.current.length;
    const slot = slotRefs.current[idx];
    const card = cardRefs.current[idx];
    const pill = pillRefs.current[idx];
    const content = contentRefs.current[idx];
    const icon = iconRefs.current[idx];
    const label = labelRefs.current[idx];

    const open = clamp(r.open, 0, 1.06);
    if (slot) {
      const h = Math.max(0, open * ROW_H);
      const mb = idx < total - 1 ? Math.max(0, open * ROW_GAP) : 0;
      slot.style.height = `${h.toFixed(2)}px`;
      slot.style.marginBottom = `${mb.toFixed(2)}px`;
      slot.style.opacity = clamp(open * 1.4, 0, 1).toFixed(3);
    }

    if (card) {
      card.style.transform = `translate(${r.x.toFixed(2)}px, 0)`;
    }

    const revealed = Math.max(0, -r.x);
    const slotW = slot ? slot.clientWidth || 266 : 266;
    const pillW = clamp(revealed - PILL_GAP, 0, slotW);

    if (pill) {
      pill.style.width = `${pillW.toFixed(2)}px`;
      pill.style.opacity = clamp((revealed - 10) / 18, 0, 1).toFixed(3);
      pill.style.backgroundColor = mixArchiveBg(r.leap);
    }

    if (content) {
      const dockZone = Math.min(pillW, PILL_DOCK_W);
      const rightAnchorX = Math.max(0, pillW - dockZone * 0.5 - ICON_SIZE * 0.5);
      const leftHugX = r.archived ? Math.max(16, (pillW - ARMED_CONTENT_W) * 0.5) : 16;
      const contentX = rightAnchorX + (leftHugX - rightAnchorX) * r.leap;
      content.style.transform = `translate(${contentX.toFixed(2)}px, 0)`;
    }

    if (icon) {
      const revealScale = clamp(0.68 + (pillW / PILL_DOCK_W) * 0.32, 0.68, 1);
      icon.style.transform = `scale(${(revealScale * r.iconScale).toFixed(3)})`;
    }

    if (label) {
      const t = clamp((r.leap - 0.25) / 0.65, 0, 1);
      label.style.opacity = t.toFixed(3);
      label.style.transform = `translate(${((1 - t) * -5).toFixed(2)}px, 0)`;
    }
  }, []);

  const paintAll = useCallback(() => {
    for (let i = 0; i < itemsRef.current.length; i++) {
      paintRow(i);
    }
  }, [paintRow]);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;
      const reduced = isReducedMotion();
      const total = itemsRef.current.length;

      let anyMoving = false;

      for (let i = 0; i < total; i++) {
        const r = rowsRef.current[i];
        if (!r) continue;

        if (reduced) {
          if (!r.dragging) {
            r.x = r.targetX;
            r.xVel = 0;
          }
          r.open = r.targetOpen;
          r.openVel = 0;
          r.leap = r.targetLeap;
          r.leapVel = 0;
          r.iconScale = 1;
          r.iconScaleVel = 0;
          paintRow(i);
          continue;
        }

        if (!r.dragging) {
          const stiffness = r.archived ? 260 : 360;
          const damping = r.archived ? 28 : 27;
          [r.x, r.xVel] = stepSpring(r.x, r.xVel, r.targetX, stiffness, damping, dt);
        }

        [r.open, r.openVel] = stepSpring(r.open, r.openVel, r.targetOpen, 310, 27, dt);
        [r.leap, r.leapVel] = stepSpring(r.leap, r.leapVel, r.targetLeap, 430, 26, dt);
        [r.iconScale, r.iconScaleVel] = stepSpring(r.iconScale, r.iconScaleVel, 1, 460, 20, dt);

        paintRow(i);

        const rowSettled =
          !r.dragging &&
          Math.abs(r.x - r.targetX) < 0.15 &&
          Math.abs(r.xVel) < 0.8 &&
          Math.abs(r.open - r.targetOpen) < 0.004 &&
          Math.abs(r.openVel) < 0.03 &&
          Math.abs(r.leap - r.targetLeap) < 0.006 &&
          Math.abs(r.leapVel) < 0.04 &&
          Math.abs(r.iconScale - 1) < 0.004 &&
          Math.abs(r.iconScaleVel) < 0.04;

        if (!rowSettled) {
          anyMoving = true;
        } else {
          r.x = r.targetX;
          r.xVel = 0;
          r.open = r.targetOpen;
          r.openVel = 0;
          r.leap = r.targetLeap;
          r.leapVel = 0;
          r.iconScale = 1;
          r.iconScaleVel = 0;
          paintRow(i);
        }
      }

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintRow]);

  useEffect(() => {
    if (rowsRef.current.length !== items.length) {
      rowsRef.current = items.map(() => createRowPhysics());
      archivedOrderRef.current = [];
      setArchivedOrder([]);
      setDockedIndex(null);
      paintAll();
    }
  }, [items, paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const closeAllDocked = useCallback(
    (exceptIdx = -1) => {
      let changed = false;
      for (let i = 0; i < itemsRef.current.length; i++) {
        const r = rowsRef.current[i];
        if (r && i !== exceptIdx && !r.archived && (r.docked || r.targetX !== 0)) {
          r.docked = false;
          r.armed = false;
          r.targetX = 0;
          r.targetLeap = 0;
          changed = true;
        }
      }
      if (changed) {
        setDockedIndex(exceptIdx >= 0 && rowsRef.current[exceptIdx]?.docked ? exceptIdx : null);
        kickLoop();
      }
    },
    [kickLoop]
  );

  const archiveRow = useCallback(
    (idx: number, announce = true, initialVelX = 0) => {
      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      r.archived = true;
      r.docked = false;
      r.dragging = false;
      r.armed = true;
      const dismissW = (slotRefs.current[idx]?.clientWidth || 266) + 16;
      r.targetX = -dismissW;
      r.xVel = Math.min(r.xVel, initialVelX - 240);
      r.targetOpen = 0;
      r.targetLeap = 1;
      r.iconScaleVel = 3.0;

      const nextStack = [...archivedOrderRef.current.filter((i) => i !== idx), idx];
      archivedOrderRef.current = nextStack;
      setArchivedOrder(nextStack);
      setDockedIndex((prev) => (prev === idx ? null : prev));
      const item = itemsRef.current[idx];
      if (item) {
        if (announce) setLiveStatus(`Archived ${item.sender}`);
        onArchiveRef.current?.(item);
      }
      kickLoop();
    },
    [kickLoop]
  );

  const restoreLast = useCallback(
    (announce = true) => {
      const stack = archivedOrderRef.current;
      if (stack.length === 0) return;

      const idx = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      archivedOrderRef.current = nextStack;
      setArchivedOrder(nextStack);

      const r = rowsRef.current[idx];
      if (!r) return;

      r.archived = false;
      r.docked = false;
      r.armed = false;
      r.dragging = false;
      r.x = isReducedMotion() ? 0 : -190;
      r.xVel = 0;
      r.targetX = 0;
      r.targetOpen = 1;
      r.leap = 0;
      r.targetLeap = 0;

      const item = itemsRef.current[idx];
      if (item) {
        if (announce) setLiveStatus(`Restored ${item.sender}`);
        onRestoreRef.current?.(item);
      }
      kickLoop();
    },
    [kickLoop]
  );

  const restoreAll = useCallback(
    (announce = true) => {
      if (archivedOrderRef.current.length === 0) return;
      const reduced = isReducedMotion();
      for (const idx of archivedOrderRef.current) {
        const r = rowsRef.current[idx];
        if (r && r.archived) {
          r.archived = false;
          r.docked = false;
          r.armed = false;
          r.dragging = false;
          r.x = reduced ? 0 : -170;
          r.xVel = 0;
          r.targetX = 0;
          r.targetOpen = 1;
          r.leap = 0;
          r.targetLeap = 0;
          const item = itemsRef.current[idx];
          if (item) onRestoreRef.current?.(item);
        }
      }
      archivedOrderRef.current = [];
      setArchivedOrder([]);
      setDockedIndex(null);
      if (announce) setLiveStatus("Restored all messages");
      kickLoop();
    },
    [kickLoop]
  );

  const resetAll = useCallback(() => {
    dragRef.current.active = false;
    dragRef.current.rowIndex = -1;
    setLiveStatus("");
    for (let i = 0; i < itemsRef.current.length; i++) {
      const r = rowsRef.current[i];
      if (!r) continue;
      r.dragging = false;
      r.docked = false;
      r.armed = false;
      r.archived = false;
      r.targetX = 0;
      r.targetOpen = 1;
      r.targetLeap = 0;
    }
    archivedOrderRef.current = [];
    setArchivedOrder([]);
    setDockedIndex(null);
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      resetAll();
    }
  }, [disabled, resetAll]);

  useImperativeHandle(
    ref,
    () => ({
      beginDemoPull: (idx: number) => {
        const r = rowsRef.current[idx];
        if (!r) return;
        r.dragging = true;
        r.armed = false;
        r.targetLeap = 0;
      },
      setDemoPullX: (idx: number, x: number) => {
        const r = rowsRef.current[idx];
        if (!r || !r.dragging) return;
        r.x = x;
        if (!r.armed && -r.x >= ARM_THRESHOLD) {
          r.armed = true;
          r.targetLeap = 1;
          r.iconScaleVel = 4.6;
          kickLoop();
        }
        paintRow(idx);
      },
      archive: (idx: number, announce = false, initialVelX = 0) => archiveRow(idx, announce, initialVelX),
      restoreLast: (announce = false) => restoreLast(announce),
      reset: resetAll,
    }),
    [archiveRow, kickLoop, paintRow, resetAll, restoreLast]
  );

  const handleRowPointerDown = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      e.stopPropagation();
      closeAllDocked(idx);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}

      dragRef.current = {
        active: true,
        rowIndex: idx,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseX: r.x,
        lastX: e.clientX,
        lastTs: performance.now(),
        velX: 0,
        lockedAxis: "",
        moved: false,
      };
    },
    [closeAllDocked]
  );

  const handleRowPointerMove = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.rowIndex !== idx || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (!d.lockedAxis) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        d.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      }
      if (d.lockedAxis !== "x") return;

      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      d.moved = true;
      r.dragging = true;

      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVel = ((e.clientX - d.lastX) / dtMs) * 1000;
      d.velX = d.velX * 0.45 + instantVel * 0.55;
      d.lastX = e.clientX;
      d.lastTs = now;

      let nextX = d.baseX + dx;
      if (nextX > 0) nextX = nextX * 0.22;
      else if (nextX < -190) nextX = -190 + (nextX + 190) * 0.35;

      r.x = nextX;
      r.xVel = 0;

      if (!r.armed && -nextX >= ARM_THRESHOLD) {
        r.armed = true;
        r.targetLeap = 1;
        r.iconScaleVel = 4.8;
        kickLoop();
      } else if (r.armed && -nextX < DISARM_THRESHOLD) {
        r.armed = false;
        r.targetLeap = 0;
        r.iconScaleVel = -2.2;
        kickLoop();
      }

      paintRow(idx);
    },
    [kickLoop, paintRow]
  );

  const endRowDrag = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.rowIndex !== idx || d.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      d.active = false;
      d.rowIndex = -1;
      d.pointerId = -1;

      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      r.dragging = false;

      if (!d.moved) {
        if (r.docked) {
          r.docked = false;
          r.armed = false;
          r.targetX = 0;
          r.targetLeap = 0;
          setDockedIndex(null);
          kickLoop();
        }
        return;
      }

      if (cancelled) {
        r.docked = false;
        r.armed = false;
        r.targetX = 0;
        r.targetLeap = 0;
        setDockedIndex(null);
        kickLoop();
        return;
      }

      const isFastFlick = d.velX < FLICK_VELOCITY && r.x < -42;
      if (r.armed || isFastFlick) {
        archiveRow(idx, true, d.velX);
        return;
      }

      if (-r.x >= 34) {
        r.docked = true;
        r.armed = false;
        r.targetX = PEEK_X;
        r.targetLeap = 0;
        setDockedIndex(idx);
        kickLoop();
        return;
      }

      r.docked = false;
      r.armed = false;
      r.targetX = 0;
      r.targetLeap = 0;
      setDockedIndex((prev) => (prev === idx ? null : prev));
      kickLoop();
    },
    [archiveRow, kickLoop]
  );

  const allArchived = count > 0 && archivedOrder.length === count;
  const hasArchived = archivedOrder.length > 0;
  const lastArchivedItem = hasArchived ? items[archivedOrder[archivedOrder.length - 1]] : null;

  return (
    <div
      className={`relative flex flex-col select-none [--archive-idle:#15803D] [--archive-armed:#16A34A] dark:[--archive-idle:#1D6A44] dark:[--archive-armed:#22995D] ${className}`}
    >
      <div role="list" aria-label="Inbox messages" className="relative flex w-full flex-col">
        {items.map((item, idx) => {
          const isArchived = archivedOrder.includes(idx);
          const isDocked = dockedIndex === idx;

          return (
            <div
              key={item.id}
              role="listitem"
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              aria-hidden={isArchived || undefined}
              className={`relative h-[50px] w-full overflow-hidden rounded-[14px] ${
                idx < count - 1 ? "mb-[6px]" : "mb-0"
              }`}
            >
              <div className="absolute inset-0 flex items-center justify-end">
                <button
                  type="button"
                  disabled={disabled || isArchived}
                  tabIndex={!disabled && !isArchived && isDocked ? 0 : -1}
                  aria-label={`Archive ${item.sender}`}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (disabled) return;
                    archiveRow(idx, true);
                  }}
                  className={`relative h-full w-0 overflow-hidden rounded-[14px] bg-[#15803D] text-white opacity-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/80 dark:bg-[#1D6A44] dark:text-[#FAFAFA] ${
                    disabled ? "pointer-events-none" : "cursor-pointer"
                  }`}
                >
                  <span
                    ref={(el) => {
                      contentRefs.current[idx] = el;
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 inline-flex items-center"
                  >
                    <span
                      ref={(el) => {
                        iconRefs.current[idx] = el;
                      }}
                      className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center"
                    >
                      <Archive className="h-[14px] w-[14px]" strokeWidth={2.1} aria-hidden="true" />
                    </span>
                    <span
                      ref={(el) => {
                        labelRefs.current[idx] = el;
                      }}
                      className="ml-[6px] text-[11.5px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap opacity-0"
                    >
                      Archive
                    </span>
                  </span>
                </button>
              </div>

              <div
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                tabIndex={!disabled && !isArchived ? 0 : -1}
                role="group"
                aria-label={`${item.sender}: ${item.preview}. Swipe left or press Delete to archive.`}
                onPointerDown={(e) => handleRowPointerDown(idx, e)}
                onPointerMove={(e) => handleRowPointerMove(idx, e)}
                onPointerUp={(e) => endRowDrag(idx, e, false)}
                onPointerCancel={(e) => endRowDrag(idx, e, true)}
                onKeyDown={(e) => {
                  if (disabled || isArchived) return;
                  if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    archiveRow(idx, true);
                  }
                }}
                className={`relative z-10 flex h-full w-full items-center gap-[10px] rounded-[14px] bg-[#F4F4F4] px-[12px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/40 motion-reduce:transition-none dark:bg-[#1E1E1E] dark:focus-visible:outline-white/75 ${
                  disabled
                    ? "pointer-events-none"
                    : "cursor-grab touch-pan-y active:cursor-grabbing [@media(hover:hover)]:hover:bg-[#ECECEC] dark:[@media(hover:hover)]:hover:bg-[#232323]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full bg-[#E5E5E5] text-[10.5px] font-semibold tracking-[-0.01em] text-[#333333] dark:bg-[#2A2A2A] dark:text-[#D4D4D4]"
                >
                  {item.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] leading-[1.3] font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F2F2F2]">
                    {item.sender}
                  </div>
                  <div className="mt-[1px] truncate text-[11px] leading-[1.3] tracking-[-0.005em] text-[#666666] dark:text-[#8F8F8F]">
                    {item.preview}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {allArchived ? (
        <div className="flex h-[56px] w-full items-center justify-between rounded-[14px] bg-[#F4F4F4] px-[14px] dark:bg-[#1A1A1A]">
          <span className="text-[12px] font-medium tracking-[-0.01em] text-[#666666] dark:text-[#9A9A9A]">
            Inbox zero
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              if (disabled) return;
              restoreAll(true);
            }}
            className={`inline-flex items-center gap-[5px] rounded-full bg-[#E6E6E6] px-[10px] py-[5px] text-[11px] font-medium text-[#141414] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 dark:bg-[#2A2A2A] dark:text-[#FAFAFA] dark:focus-visible:outline-white/75 ${
              disabled
                ? "pointer-events-none"
                : "cursor-pointer [@media(hover:hover)]:hover:bg-[#DCDCDC] dark:[@media(hover:hover)]:hover:bg-[#353535]"
            }`}
          >
            <RotateCcw className="h-[11px] w-[11px]" strokeWidth={2.2} aria-hidden="true" />
            Restore all
          </button>
        </div>
      ) : null}

      <div
        aria-hidden={!hasArchived || allArchived}
        className={`flex justify-center overflow-hidden transition-[height,opacity,transform,margin] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          hasArchived && !allArchived
            ? "mt-[10px] h-[30px] translate-y-0 opacity-100"
            : "pointer-events-none mt-0 h-0 translate-y-[6px] opacity-0"
        }`}
      >
        <button
          type="button"
          disabled={disabled || !hasArchived || allArchived}
          tabIndex={!disabled && hasArchived && !allArchived ? 0 : -1}
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            restoreLast(true);
          }}
          className={`inline-flex h-[28px] items-center gap-[7px] rounded-full bg-[#EFEFEF] px-[12px] text-[11.5px] font-medium tracking-[-0.01em] text-[#333333] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 dark:bg-[#262626] dark:text-[#D8D8D8] dark:focus-visible:outline-white/75 ${
            disabled
              ? "pointer-events-none"
              : "cursor-pointer [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:[@media(hover:hover)]:hover:bg-[#303030]"
          }`}
        >
          <span className="max-w-[110px] truncate text-[#666666] dark:text-[#9A9A9A]">
            {lastArchivedItem ? `Archived ${lastArchivedItem.sender}` : "Archived"}
          </span>
          <span className="inline-flex items-center gap-[3.5px] text-[#141414] dark:text-[#FAFAFA]">
            <RotateCcw className="h-[11px] w-[11px]" strokeWidth={2.2} aria-hidden="true" />
            Undo
          </span>
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
