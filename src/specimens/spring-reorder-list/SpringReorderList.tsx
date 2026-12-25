"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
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

interface ItemPhys {
  y: number; yVel: number; targetY: number;
  scale: number; scaleVel: number; targetScale: number;
  rotate: number; rotateVel: number; targetRotate: number;
  lift: number; liftVel: number; targetLift: number;
  dragging: boolean;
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

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const isReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function initPhys(idx: number): ItemPhys {
  return {
    y: idx * ROW_STEP, yVel: 0, targetY: idx * ROW_STEP,
    scale: 1, scaleVel: 0, targetScale: 1,
    rotate: 0, rotateVel: 0, targetRotate: 0,
    lift: 0, liftVel: 0, targetLift: 0,
    dragging: false,
  };
}

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nv = vel + ((target - v) * k - vel * c) * dt;
  return [v + nv * dt, nv];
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

  const dom = useRef({
    items: [] as Array<HTMLDivElement | null>,
    grips: [] as Array<HTMLSpanElement | null>,
    ghost: null as HTMLDivElement | null,
  });

  const st = useRef({
    items,
    onReorder,
    disabled,
    prevDisabled: disabled,
    order: items.map((_, i) => i),
    physics: items.map((_, i) => initPhys(i)),
    ghost: { y: 0, yVel: 0, targetY: 0, opacity: 0, opacityVel: 0, targetOpacity: 0 },
    raf: 0,
    lastTime: 0,
    elevatedIdx: -1,
    drag: { active: false, itemIdx: -1, pointerId: -1, startY: 0, baseY: 0, lastY: 0, lastTs: 0, velY: 0 },
  });

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  useEffect(() => {
    st.current.items = items;
    st.current.onReorder = onReorder;
    st.current.disabled = disabled;
  }, [items, onReorder, disabled]);

  const syncTargetsFromOrder = useCallback(() => {
    const { order, physics } = st.current;
    for (let slot = 0; slot < order.length; slot++) {
      const p = physics[order[slot]];
      if (p) p.targetY = slot * ROW_STEP;
    }
  }, []);

  const paintAll = useCallback(() => {
    const { ghost, items: curItems, physics, elevatedIdx } = st.current;
    if (dom.current.ghost) {
      dom.current.ghost.style.transform = `translate(0, ${ghost.y.toFixed(2)}px)`;
      dom.current.ghost.style.opacity = clamp(ghost.opacity, 0, 1).toFixed(3);
    }
    for (let i = 0; i < curItems.length; i++) {
      const p = physics[i];
      const el = dom.current.items[i];
      const grip = dom.current.grips[i];
      if (!el || !p) continue;
      el.style.transform = `translate(0, ${p.y.toFixed(2)}px) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(3)}deg)`;
      if (p.lift > 0.01) {
        const pct = (clamp(p.lift, 0, 1) * 100).toFixed(1);
        el.style.backgroundColor = `color-mix(in srgb, var(--row-lifted) ${pct}%, var(--row-rest))`;
        el.style.boxShadow = `0 0 0 1px color-mix(in srgb, var(--row-ring) ${pct}%, transparent), 0 6px 18px -4px color-mix(in srgb, var(--row-shadow) ${pct}%, transparent)`;
      } else {
        el.style.backgroundColor = "";
        el.style.boxShadow = "";
      }
      el.style.zIndex = i === elevatedIdx ? "20" : "10";
      if (grip) grip.style.opacity = (0.48 + clamp(p.lift, 0, 1) * 0.52).toFixed(3);
    }
  }, []);

  const kickLoop = useCallback(() => {
    const s = st.current;
    if (s.raf !== 0) return;
    s.lastTime = 0;

    const tick = (now: number) => {
      const dt = s.lastTime ? Math.min(0.032, (now - s.lastTime) / 1000) : 0.016;
      s.lastTime = now;
      const g = s.ghost;
      const total = s.items.length;

      if (isReduced()) {
        g.y = g.targetY; g.yVel = 0;
        g.opacity = g.targetOpacity; g.opacityVel = 0;
        for (let i = 0; i < total; i++) {
          const p = s.physics[i];
          if (!p) continue;
          if (!p.dragging) { p.y = p.targetY; p.yVel = 0; }
          p.scale = p.targetScale; p.scaleVel = 0;
          p.rotate = 0; p.rotateVel = 0;
          p.lift = p.targetLift; p.liftVel = 0;
        }
        if (s.elevatedIdx >= 0 && !s.physics[s.elevatedIdx]?.dragging) s.elevatedIdx = -1;
        paintAll();
        s.raf = 0;
        return;
      }

      let anyMoving = false;
      [g.y, g.yVel] = stepSpring(g.y, g.yVel, g.targetY, 440, 30, dt);
      [g.opacity, g.opacityVel] = stepSpring(g.opacity, g.opacityVel, g.targetOpacity, 360, 28, dt);
      if (Math.abs(g.y - g.targetY) > 0.1 || Math.abs(g.yVel) > 0.5 || Math.abs(g.opacity - g.targetOpacity) > 0.008 || Math.abs(g.opacityVel) > 0.04) {
        anyMoving = true;
      } else {
        g.y = g.targetY; g.yVel = 0;
        g.opacity = g.targetOpacity; g.opacityVel = 0;
      }

      for (let i = 0; i < total; i++) {
        const p = s.physics[i];
        if (!p) continue;
        if (!p.dragging) [p.y, p.yVel] = stepSpring(p.y, p.yVel, p.targetY, 420, 29, dt);
        [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.targetScale, 460, 27, dt);
        [p.rotate, p.rotateVel] = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 24, dt);
        [p.lift, p.liftVel] = stepSpring(p.lift, p.liftVel, p.targetLift, 380, 28, dt);

        const settled =
          !p.dragging &&
          Math.abs(p.y - p.targetY) < 0.12 && Math.abs(p.yVel) < 0.6 &&
          Math.abs(p.scale - p.targetScale) < 0.0008 && Math.abs(p.scaleVel) < 0.005 &&
          Math.abs(p.rotate - p.targetRotate) < 0.01 && Math.abs(p.rotateVel) < 0.05 &&
          Math.abs(p.lift - p.targetLift) < 0.008 && Math.abs(p.liftVel) < 0.04;

        if (!settled) {
          anyMoving = true;
        } else {
          p.y = p.targetY; p.yVel = 0;
          p.scale = p.targetScale; p.scaleVel = 0;
          p.rotate = p.targetRotate; p.rotateVel = 0;
          p.lift = p.targetLift; p.liftVel = 0;
          if (i === s.elevatedIdx) s.elevatedIdx = -1;
        }
      }

      paintAll();
      s.raf = anyMoving ? window.requestAnimationFrame(tick) : 0;
    };

    s.raf = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useEffect(() => {
    const s = st.current;
    if (s.physics.length !== items.length) {
      s.order = items.map((_, i) => i);
      s.physics = items.map((_, i) => initPhys(i));
      s.elevatedIdx = -1;
      s.ghost.targetOpacity = 0;
      paintAll();
    }
  }, [items, paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    const s = st.current;
    return () => {
      if (s.raf !== 0) { window.cancelAnimationFrame(s.raf); s.raf = 0; }
    };
  }, []);

  const moveItemToSlot = useCallback(
    (itemIdx: number, desiredSlot: number) => {
      const s = st.current;
      const clamped = clamp(desiredSlot, 0, s.items.length - 1);
      const curSlot = s.order.indexOf(itemIdx);
      if (curSlot === -1 || curSlot === clamped) return false;
      const next = [...s.order];
      next.splice(curSlot, 1);
      next.splice(clamped, 0, itemIdx);
      s.order = next;
      syncTargetsFromOrder();
      s.ghost.targetY = clamped * ROW_STEP;
      return true;
    },
    [syncTargetsFromOrder]
  );

  const resetList = useCallback(() => {
    const s = st.current;
    s.drag.active = false;
    s.drag.itemIdx = -1;
    setDraggingId(null);
    setLiveStatus("");
    const total = s.items.length;
    s.order = Array.from({ length: total }, (_, i) => i);
    s.ghost.targetOpacity = 0;
    for (let i = 0; i < total; i++) {
      const p = s.physics[i];
      if (!p) continue;
      Object.assign(p, { dragging: false, targetY: i * ROW_STEP, targetScale: 1, targetRotate: 0, targetLift: 0 });
    }
    s.elevatedIdx = -1;
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const was = st.current.prevDisabled;
    st.current.prevDisabled = disabled;
    if (!was && disabled) resetList();
  }, [disabled, resetList]);

  useImperativeHandle(
    ref,
    () => ({
      liftSlot: (fromSlot) => {
        const s = st.current;
        const idx = s.order[fromSlot] ?? -1;
        const p = s.physics[idx];
        if (!p) return -1;
        s.elevatedIdx = idx;
        Object.assign(p, { dragging: true, targetScale: 1.032, targetLift: 1 });
        s.ghost.y = s.ghost.targetY = fromSlot * ROW_STEP;
        s.ghost.targetOpacity = 1;
        kickLoop();
        return idx;
      },
      glideItem: (idx, y, rotate, desiredSlot) => {
        const p = st.current.physics[idx];
        if (!p || !p.dragging) return;
        p.y = y;
        p.targetRotate = rotate;
        if (moveItemToSlot(idx, desiredSlot)) kickLoop();
        paintAll();
      },
      dropItem: (idx) => {
        const p = st.current.physics[idx];
        if (!p) return;
        Object.assign(p, { dragging: false, targetScale: 1, targetRotate: 0, targetLift: 0 });
        st.current.ghost.targetOpacity = 0;
        syncTargetsFromOrder();
        kickLoop();
      },
      stepSlot: (fromSlot, toSlot) => {
        const idx = st.current.order[fromSlot];
        if (idx === undefined) return;
        moveItemToSlot(idx, toSlot);
        kickLoop();
      },
      reset: resetList,
    }),
    [kickLoop, moveItemToSlot, paintAll, resetList, syncTargetsFromOrder]
  );

  const emitOrder = useCallback(() => {
    const s = st.current;
    s.onReorder?.(s.order.map((idx) => s.items[idx]));
  }, []);

  const handlePointerDown = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const s = st.current;
      if (s.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.stopPropagation();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      for (const item of s.physics) {
        Object.assign(item, { dragging: false, targetScale: 1, targetRotate: 0, targetLift: 0 });
      }
      const p = s.physics[idx];
      if (!p) return;
      const slot = s.order.indexOf(idx);
      s.elevatedIdx = idx;
      Object.assign(p, { dragging: true, targetScale: isReduced() ? 1 : 1.032, targetLift: 1 });
      s.ghost.y = s.ghost.targetY = slot * ROW_STEP;
      s.ghost.targetOpacity = 1;
      s.drag = { active: true, itemIdx: idx, pointerId: e.pointerId, startY: e.clientY, baseY: p.y, lastY: e.clientY, lastTs: performance.now(), velY: 0 };
      setDraggingId(s.items[idx]?.id ?? null);
      kickLoop();
    },
    [kickLoop]
  );

  const handlePointerMove = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const s = st.current;
      const d = s.drag;
      if (!d.active || d.itemIdx !== idx || d.pointerId !== e.pointerId) return;
      const p = s.physics[idx];
      if (!p) return;
      const now = performance.now();
      const instantVel = ((e.clientY - d.lastY) / Math.max(4, now - d.lastTs)) * 1000;
      d.velY = d.velY * 0.5 + instantVel * 0.5;
      d.lastY = e.clientY;
      d.lastTs = now;

      let nextY = d.baseY + (e.clientY - d.startY);
      if (nextY < 0) nextY *= 0.28;
      else if (nextY > maxSlotY) nextY = maxSlotY + (nextY - maxSlotY) * 0.28;

      p.y = nextY;
      p.yVel = 0;
      p.targetRotate = clamp(d.velY * 0.0014, -1.35, 1.35);
      if (moveItemToSlot(idx, clamp(Math.round(nextY / ROW_STEP), 0, count - 1))) kickLoop();
      paintAll();
    },
    [count, kickLoop, maxSlotY, moveItemToSlot, paintAll]
  );

  const endPointerDrag = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const s = st.current;
      const d = s.drag;
      if (!d.active || d.itemIdx !== idx || d.pointerId !== e.pointerId) return;
      try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      d.active = false; d.itemIdx = -1; d.pointerId = -1;

      const p = s.physics[idx];
      if (!p) return;
      Object.assign(p, { dragging: false, yVel: clamp(d.velY * 0.4, -460, 460), targetScale: 1, targetRotate: 0, targetLift: 0 });
      s.ghost.targetOpacity = 0;
      syncTargetsFromOrder();
      setDraggingId(null);
      setLiveStatus(`Moved ${s.items[idx]?.label} to position ${s.order.indexOf(idx) + 1} of ${count}`);
      emitOrder();
      kickLoop();
    },
    [count, emitOrder, kickLoop, syncTargetsFromOrder]
  );

  const handleKeyDown = useCallback(
    (idx: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      const s = st.current;
      if (s.disabled || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const curSlot = s.order.indexOf(idx);
      const nextSlot = clamp(curSlot + (e.key === "ArrowUp" ? -1 : 1), 0, count - 1);
      if (nextSlot === curSlot) return;
      s.elevatedIdx = idx;
      if (s.physics[idx]) s.physics[idx].scaleVel = 1.1;
      moveItemToSlot(idx, nextSlot);
      setLiveStatus(`Moved ${s.items[idx]?.label} to position ${nextSlot + 1} of ${count}`);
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
        ref={(el) => { dom.current.ghost = el; }}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 z-0 h-[42px] rounded-[12px] bg-[#E8E8E8] opacity-0 dark:bg-[#181818]"
      />

      {items.map((item, idx) => {
        const isDragging = draggingId === item.id;
        return (
          <div
            key={item.id}
            role="listitem"
            ref={(el) => { dom.current.items[idx] = el; }}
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
              ref={(el) => { dom.current.grips[idx] = el; }}
              aria-hidden="true"
              className="inline-flex h-[16px] w-[14px] shrink-0 items-center justify-center text-[#737373] opacity-50 transition-opacity duration-150 [@media(hover:hover)]:group-hover:opacity-90 dark:text-[#A3A3A3]"
            >
              <GripVertical className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F0F0F0]">
              {item.label}
            </span>
            {item.tag && (
              <span className="shrink-0 rounded-full bg-[#E6E6E6] px-[8px] py-[3.5px] text-[10.5px] leading-none font-medium tracking-[-0.005em] text-[#5C5C5C] dark:bg-[#272727] dark:text-[#9A9A9A]">
                {item.tag}
              </span>
            )}
          </div>
        );
      })}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
