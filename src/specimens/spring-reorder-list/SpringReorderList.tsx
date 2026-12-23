"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { GripVertical } from "lucide-react";

export interface SpringReorderItem {
  id: string;
  label: string;
  tag?: string;
}

export interface SpringReorderListHandle {
  liftSlot: (fromSlot: number) => number;
  glideItem: (itemIdx: number, y: number, rotate: number, desiredSlot: number) => void;
  dropItem: (itemIdx: number) => void;
  stepSlot: (fromSlot: number, toSlot: number) => void;
  reset: () => void;
}

export interface SpringReorderListProps {
  items?: readonly SpringReorderItem[];
  onReorder?: (orderedItems: SpringReorderItem[]) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<SpringReorderListHandle>;
}

const DEFAULT_ITEMS: readonly SpringReorderItem[] = [
  { id: "spring", label: "Spring physics", tag: "Motion" },
  { id: "type", label: "Type hierarchy", tag: "Type" },
  { id: "surface", label: "Surface tokens", tag: "Color" },
  { id: "focus", label: "Focus states", tag: "A11y" },
];

const ROW_H = 42;
const ROW_GAP = 6;
const ROW_STEP = ROW_H + ROW_GAP;

interface ItemPhysics {
  y: number;
  yVel: number;
  targetY: number;
  scale: number;
  scaleVel: number;
  targetScale: number;
  rotate: number;
  rotateVel: number;
  targetRotate: number;
  lift: number;
  liftVel: number;
  targetLift: number;
  dragging: boolean;
}

function createInitialPhysics(idx: number): ItemPhysics {
  return {
    y: idx * ROW_STEP,
    yVel: 0,
    targetY: idx * ROW_STEP,
    scale: 1,
    scaleVel: 0,
    targetScale: 1,
    rotate: 0,
    rotateVel: 0,
    targetRotate: 0,
    lift: 0,
    liftVel: 0,
    targetLift: 0,
    dragging: false,
  };
}

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function mixCardTone(lift: number): string {
  const pct = (clamp(lift, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--row-lifted) ${pct}%, var(--row-rest))`;
}

function mixCardShadow(lift: number): string {
  const pct = (clamp(lift, 0, 1) * 100).toFixed(1);
  return `0 0 0 1px color-mix(in srgb, var(--row-ring) ${pct}%, transparent), 0 6px 18px -4px color-mix(in srgb, var(--row-shadow) ${pct}%, transparent)`;
}

export function SpringReorderList({
  items = DEFAULT_ITEMS,
  onReorder,
  disabled = false,
  className = "",
  ref,
}: SpringReorderListProps) {
  const count = items.length;
  const maxSlotY = Math.max(0, (count - 1) * ROW_STEP);
  const listHeight = count > 0 ? count * ROW_H + (count - 1) * ROW_GAP : 0;

  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const gripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const slotGhostRef = useRef<HTMLDivElement | null>(null);

  const itemsRef = useRef(items);
  const onReorderRef = useRef(onReorder);
  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);

  const orderRef = useRef<number[]>(items.map((_, i) => i));
  const physicsRef = useRef<ItemPhysics[]>(items.map((_, i) => createInitialPhysics(i)));
  const ghostRef = useRef({
    y: 0,
    yVel: 0,
    targetY: 0,
    opacity: 0,
    opacityVel: 0,
    targetOpacity: 0,
  });

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const elevatedIdxRef = useRef(-1);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const dragRef = useRef({
    active: false,
    itemIdx: -1,
    pointerId: -1,
    startY: 0,
    baseY: 0,
    lastY: 0,
    lastTs: 0,
    velY: 0,
  });

  useEffect(() => {
    itemsRef.current = items;
    onReorderRef.current = onReorder;
    disabledRef.current = disabled;
  }, [items, onReorder, disabled]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const syncTargetsFromOrder = useCallback(() => {
    const order = orderRef.current;
    for (let slot = 0; slot < order.length; slot++) {
      const itemIdx = order[slot];
      const p = physicsRef.current[itemIdx];
      if (p) p.targetY = slot * ROW_STEP;
    }
  }, []);

  const paintAll = useCallback(() => {
    const g = ghostRef.current;
    if (slotGhostRef.current) {
      slotGhostRef.current.style.transform = `translate(0, ${g.y.toFixed(2)}px)`;
      slotGhostRef.current.style.opacity = clamp(g.opacity, 0, 1).toFixed(3);
    }

    const total = itemsRef.current.length;
    for (let i = 0; i < total; i++) {
      const p = physicsRef.current[i];
      const el = itemRefs.current[i];
      const grip = gripRefs.current[i];
      if (!el || !p) continue;

      el.style.transform = `translate(0, ${p.y.toFixed(2)}px) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(3)}deg)`;
      el.style.backgroundColor = p.lift > 0.01 ? mixCardTone(p.lift) : "";
      el.style.boxShadow = p.lift > 0.01 ? mixCardShadow(p.lift) : "";
      el.style.zIndex = i === elevatedIdxRef.current ? "20" : "10";

      if (grip) {
        grip.style.opacity = (0.48 + clamp(p.lift, 0, 1) * 0.52).toFixed(3);
      }
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      let anyMoving = false;
      const g = ghostRef.current;
      const total = itemsRef.current.length;

      if (isReducedMotion()) {
        g.y = g.targetY;
        g.yVel = 0;
        g.opacity = g.targetOpacity;
        g.opacityVel = 0;

        for (let i = 0; i < total; i++) {
          const p = physicsRef.current[i];
          if (!p) continue;
          if (!p.dragging) {
            p.y = p.targetY;
            p.yVel = 0;
          }
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.rotate = 0;
          p.rotateVel = 0;
          p.lift = p.targetLift;
          p.liftVel = 0;
        }
        if (elevatedIdxRef.current >= 0 && !physicsRef.current[elevatedIdxRef.current]?.dragging) {
          elevatedIdxRef.current = -1;
        }
        paintAll();
        rafRef.current = 0;
        return;
      }

      [g.y, g.yVel] = stepSpring(g.y, g.yVel, g.targetY, 440, 30, dt);
      [g.opacity, g.opacityVel] = stepSpring(g.opacity, g.opacityVel, g.targetOpacity, 360, 28, dt);

      if (
        Math.abs(g.y - g.targetY) > 0.1 ||
        Math.abs(g.yVel) > 0.5 ||
        Math.abs(g.opacity - g.targetOpacity) > 0.008 ||
        Math.abs(g.opacityVel) > 0.04
      ) {
        anyMoving = true;
      } else {
        g.y = g.targetY;
        g.yVel = 0;
        g.opacity = g.targetOpacity;
        g.opacityVel = 0;
      }

      for (let i = 0; i < total; i++) {
        const p = physicsRef.current[i];
        if (!p) continue;

        if (!p.dragging) {
          [p.y, p.yVel] = stepSpring(p.y, p.yVel, p.targetY, 420, 29, dt);
        }

        [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.targetScale, 460, 27, dt);
        [p.rotate, p.rotateVel] = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 24, dt);
        [p.lift, p.liftVel] = stepSpring(p.lift, p.liftVel, p.targetLift, 380, 28, dt);

        const itemSettled =
          !p.dragging &&
          Math.abs(p.y - p.targetY) < 0.12 &&
          Math.abs(p.yVel) < 0.6 &&
          Math.abs(p.scale - p.targetScale) < 0.0008 &&
          Math.abs(p.scaleVel) < 0.005 &&
          Math.abs(p.rotate - p.targetRotate) < 0.01 &&
          Math.abs(p.rotateVel) < 0.05 &&
          Math.abs(p.lift - p.targetLift) < 0.008 &&
          Math.abs(p.liftVel) < 0.04;

        if (!itemSettled) {
          anyMoving = true;
        } else {
          p.y = p.targetY;
          p.yVel = 0;
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.rotate = p.targetRotate;
          p.rotateVel = 0;
          p.lift = p.targetLift;
          p.liftVel = 0;
          if (i === elevatedIdxRef.current) {
            elevatedIdxRef.current = -1;
          }
        }
      }

      paintAll();

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useEffect(() => {
    if (physicsRef.current.length !== items.length) {
      orderRef.current = items.map((_, i) => i);
      physicsRef.current = items.map((_, i) => createInitialPhysics(i));
      elevatedIdxRef.current = -1;
      ghostRef.current.targetOpacity = 0;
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

  const moveItemToSlot = useCallback(
    (itemIdx: number, desiredSlot: number) => {
      const total = itemsRef.current.length;
      const clampedSlot = clamp(desiredSlot, 0, total - 1);
      const order = orderRef.current;
      const currentSlot = order.indexOf(itemIdx);
      if (currentSlot === -1 || currentSlot === clampedSlot) return false;

      const nextOrder = [...order];
      nextOrder.splice(currentSlot, 1);
      nextOrder.splice(clampedSlot, 0, itemIdx);
      orderRef.current = nextOrder;

      syncTargetsFromOrder();
      ghostRef.current.targetY = clampedSlot * ROW_STEP;
      return true;
    },
    [syncTargetsFromOrder]
  );

  const resetList = useCallback(() => {
    dragRef.current.active = false;
    dragRef.current.itemIdx = -1;
    setDraggingId(null);
    setLiveStatus("");
    const total = itemsRef.current.length;
    orderRef.current = Array.from({ length: total }, (_, i) => i);
    ghostRef.current.targetOpacity = 0;
    for (let i = 0; i < total; i++) {
      const p = physicsRef.current[i];
      if (!p) continue;
      p.dragging = false;
      p.targetY = i * ROW_STEP;
      p.targetScale = 1;
      p.targetRotate = 0;
      p.targetLift = 0;
    }
    elevatedIdxRef.current = -1;
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      resetList();
    }
  }, [disabled, resetList]);

  useImperativeHandle(
    ref,
    () => ({
      liftSlot: (fromSlot: number) => {
        const itemIdx = orderRef.current[fromSlot] ?? -1;
        const p = physicsRef.current[itemIdx];
        if (!p) return -1;
        elevatedIdxRef.current = itemIdx;
        p.dragging = true;
        p.targetScale = 1.032;
        p.targetLift = 1;
        ghostRef.current.y = fromSlot * ROW_STEP;
        ghostRef.current.targetY = fromSlot * ROW_STEP;
        ghostRef.current.targetOpacity = 1;
        kickLoop();
        return itemIdx;
      },
      glideItem: (itemIdx: number, y: number, rotate: number, desiredSlot: number) => {
        const p = physicsRef.current[itemIdx];
        if (!p || !p.dragging) return;
        p.y = y;
        p.targetRotate = rotate;
        if (moveItemToSlot(itemIdx, desiredSlot)) {
          kickLoop();
        }
        paintAll();
      },
      dropItem: (itemIdx: number) => {
        const p = physicsRef.current[itemIdx];
        if (!p) return;
        p.dragging = false;
        p.targetScale = 1;
        p.targetRotate = 0;
        p.targetLift = 0;
        ghostRef.current.targetOpacity = 0;
        syncTargetsFromOrder();
        kickLoop();
      },
      stepSlot: (fromSlot: number, toSlot: number) => {
        const itemIdx = orderRef.current[fromSlot];
        if (itemIdx === undefined) return;
        moveItemToSlot(itemIdx, toSlot);
        kickLoop();
      },
      reset: resetList,
    }),
    [kickLoop, moveItemToSlot, paintAll, resetList, syncTargetsFromOrder]
  );

  const emitOrder = useCallback(() => {
    if (!onReorderRef.current) return;
    onReorderRef.current(orderRef.current.map((idx) => itemsRef.current[idx]));
  }, []);

  const handlePointerDown = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.stopPropagation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}

      for (let i = 0; i < physicsRef.current.length; i++) {
        physicsRef.current[i].dragging = false;
        physicsRef.current[i].targetScale = 1;
        physicsRef.current[i].targetRotate = 0;
        physicsRef.current[i].targetLift = 0;
      }

      const p = physicsRef.current[itemIdx];
      if (!p) return;
      const slot = orderRef.current.indexOf(itemIdx);
      elevatedIdxRef.current = itemIdx;
      p.dragging = true;
      p.targetScale = isReducedMotion() ? 1 : 1.032;
      p.targetLift = 1;

      ghostRef.current.y = slot * ROW_STEP;
      ghostRef.current.targetY = slot * ROW_STEP;
      ghostRef.current.targetOpacity = 1;

      dragRef.current = {
        active: true,
        itemIdx,
        pointerId: e.pointerId,
        startY: e.clientY,
        baseY: p.y,
        lastY: e.clientY,
        lastTs: performance.now(),
        velY: 0,
      };

      setDraggingId(itemsRef.current[itemIdx]?.id ?? null);
      kickLoop();
    },
    [kickLoop]
  );

  const handlePointerMove = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.itemIdx !== itemIdx || d.pointerId !== e.pointerId) return;

      const p = physicsRef.current[itemIdx];
      if (!p) return;
      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVel = ((e.clientY - d.lastY) / dtMs) * 1000;
      d.velY = d.velY * 0.5 + instantVel * 0.5;
      d.lastY = e.clientY;
      d.lastTs = now;

      let nextY = d.baseY + (e.clientY - d.startY);
      if (nextY < 0) nextY = nextY * 0.28;
      else if (nextY > maxSlotY) nextY = maxSlotY + (nextY - maxSlotY) * 0.28;

      p.y = nextY;
      p.yVel = 0;
      p.targetRotate = clamp(d.velY * 0.0014, -1.35, 1.35);

      const desiredSlot = clamp(Math.round(nextY / ROW_STEP), 0, count - 1);
      if (moveItemToSlot(itemIdx, desiredSlot)) {
        kickLoop();
      }
      paintAll();
    },
    [count, kickLoop, maxSlotY, moveItemToSlot, paintAll]
  );

  const endPointerDrag = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.itemIdx !== itemIdx || d.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      d.active = false;
      d.itemIdx = -1;
      d.pointerId = -1;

      const p = physicsRef.current[itemIdx];
      if (!p) return;
      p.dragging = false;
      p.yVel = clamp(d.velY * 0.4, -460, 460);
      p.targetScale = 1;
      p.targetRotate = 0;
      p.targetLift = 0;
      ghostRef.current.targetOpacity = 0;

      syncTargetsFromOrder();
      setDraggingId(null);

      const finalSlot = orderRef.current.indexOf(itemIdx);
      setLiveStatus(`Moved ${itemsRef.current[itemIdx]?.label} to position ${finalSlot + 1} of ${count}`);
      emitOrder();
      kickLoop();
    },
    [count, emitOrder, kickLoop, syncTargetsFromOrder]
  );

  const handleKeyDown = useCallback(
    (itemIdx: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabledRef.current) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();

      const currentSlot = orderRef.current.indexOf(itemIdx);
      const nextSlot = clamp(currentSlot + (e.key === "ArrowUp" ? -1 : 1), 0, count - 1);
      if (nextSlot === currentSlot) return;

      elevatedIdxRef.current = itemIdx;
      const p = physicsRef.current[itemIdx];
      if (p) p.scaleVel = 1.1;
      moveItemToSlot(itemIdx, nextSlot);
      setLiveStatus(`Moved ${itemsRef.current[itemIdx]?.label} to position ${nextSlot + 1} of ${count}`);
      emitOrder();
      kickLoop();
    },
    [count, emitOrder, kickLoop, moveItemToSlot]
  );

  return (
    <div
      role="list"
      aria-label="Reorderable task list. Drag or use Up and Down arrow keys to reorder."
      className={`relative w-[262px] max-w-full select-none [--row-lifted:#FFFFFF] [--row-rest:#F3F3F3] [--row-ring:rgba(0,0,0,0.06)] [--row-shadow:rgba(0,0,0,0.08)] dark:[--row-lifted:#2D2D2D] dark:[--row-rest:#1E1E1E] dark:[--row-ring:transparent] dark:[--row-shadow:transparent] ${className}`}
      style={{ height: `${listHeight}px` }}
    >
      <div
        ref={slotGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 z-0 h-[42px] rounded-[12px] bg-[#E8E8E8] opacity-0 dark:bg-[#181818]"
      />

      {items.map((item, idx) => {
        const isDragging = draggingId === item.id;
        return (
          <div
            key={item.id}
            role="listitem"
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            tabIndex={disabled ? -1 : 0}
            aria-label={`${item.label}${item.tag ? `, ${item.tag}` : ""}. Press Up or Down arrow to reorder.`}
            onPointerDown={(e) => handlePointerDown(idx, e)}
            onPointerMove={(e) => handlePointerMove(idx, e)}
            onPointerUp={(e) => endPointerDrag(idx, e)}
            onPointerCancel={(e) => endPointerDrag(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className={`group absolute top-0 right-0 left-0 z-10 flex h-[42px] items-center gap-[9px] rounded-[12px] bg-[#F3F3F3] px-[11px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 motion-reduce:transition-none dark:bg-[#1E1E1E] dark:focus-visible:outline-white/75 ${
              disabled
                ? "pointer-events-none"
                : isDragging
                  ? "cursor-grabbing touch-none"
                  : "cursor-grab touch-none [@media(hover:hover)]:hover:bg-[#EAEAEA] dark:[@media(hover:hover)]:hover:bg-[#242424]"
            }`}
          >
            <span
              ref={(el) => {
                gripRefs.current[idx] = el;
              }}
              aria-hidden="true"
              className="inline-flex h-[16px] w-[14px] shrink-0 items-center justify-center text-[#737373] opacity-50 transition-opacity duration-150 [@media(hover:hover)]:group-hover:opacity-90 dark:text-[#A3A3A3]"
            >
              <GripVertical className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
            </span>

            <span className="min-w-0 flex-1 truncate text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F0F0F0]">
              {item.label}
            </span>

            {item.tag ? (
              <span className="shrink-0 rounded-full bg-[#E6E6E6] px-[8px] py-[3.5px] text-[10.5px] leading-none font-medium tracking-[-0.005em] text-[#5C5C5C] dark:bg-[#272727] dark:text-[#9A9A9A]">
                {item.tag}
              </span>
            ) : null}
          </div>
        );
      })}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
