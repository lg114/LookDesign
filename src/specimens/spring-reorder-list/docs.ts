import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Spring Reorder List (zero third-party drag-and-drop libraries) where grabbing any item lifts it cleanly via tonal elevation (#1E1E1E -> #2D2D2D) and scale (1 -> 1.032) with velocity-responsive micro-tilt, sibling rows smoothly make way using interruptible 2nd-order springs (never teleporting DOM nodes mid-drag), a subtle recessed target slot glides underneath, and releasing preserves vertical inertia as the card lands precisely into its new slot. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing task/sidebar/queue lists, and whether ordered IDs are persisted to state or a backend) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the list fixed-height rows (42px + 6px gap) or support variable row heights, and (b) whether reordering should emit the new ordered item array via onReorder or manage order internally. Wait for my go-ahead.

1. Pure-Flat Rows, Absolute Slot Mapping & Recessed Target Slot (zero borders, zero drop shadows)
- Container (w-[262px] max-w-full, relative, height = items.length * 42 + (items.length - 1) * 6):
  - Keep all items stably mounted in original DOM order (position: absolute; top: 0; left: 0; right: 0; h-[42px]) and store logical positions in orderRef ([0, 1, 2, 3]), mapping each item's resting targetY = slotIndex * 48px so sibling springs stay 100% interruptible.
  - Row surface: rounded-[12px], bg-[#1E1E1E] resting (hover #242424), interpolating smoothly to #2D2D2D while lifted (zIndex 20 until landing settles). Left GripVertical handle (opacity 0.48 -> 1.0), crisp label (#F0F0F0), and right tag pill (bg-[#272727] text-[#9A9A9A], WCAG AA).
  - Underlay target slot indicator (z-0, h-[42px], rounded-[12px], bg-[#181818]) fades in and springs to desiredSlot * 48px underneath the dragged row.

2. Interruptible 2nd-Order Spring Physics & Keyboard Reordering
- Single demand-driven rAF loop drives all items' vertical position (y: k=420, c=29), lift scale (scale: k=460, c=27), velocity micro-tilt (rotate: k=340, c=24, clamped +/-1.35deg), tonal lift (lift: k=380, c=28), and target slot ghost (y: k=440, c=30, opacity: k=360, c=28; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize all positions synchronously inside useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture + touch-none):
  - Dragging applies 0.28x rubber-band resistance past the top/bottom bounds and splices logical order immediately whenever Math.round(y / 48) crosses a new slot, triggering sibling springs in real time.
  - Releasing injects 0.4x of pointer release velocity (clamped +/-460px/s) into yVel for natural inertia landing while keeping zIndex elevated until settled.
- Keyboard & a11y: focused rows reorder with ArrowUp / ArrowDown (with a crisp tactile scale impulse), dedicated sr-only role="status" aria-live="polite" announces the new 1-based position, and prefers-reduced-motion snaps instantly with zero wobble.

3. Check
- Dragging any row lifts it cleanly without shadows or borders, siblings spring aside smoothly even under rapid direction reversals, releasing lands with damped inertia into the recessed target slot, and ArrowUp/ArrowDown reorders cleanly via keyboard.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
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

export interface SpringReorderListProps {
  items?: readonly SpringReorderItem[];
  onReorder?: (orderedItems: SpringReorderItem[]) => void;
  className?: string;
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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

function mixCardTone(lift: number): string {
  const t = clamp(lift, 0, 1);
  const v = Math.round(30 + 15 * t);
  return \`rgb(\${v}, \${v}, \${v})\`;
}

export function SpringReorderList({
  items = DEFAULT_ITEMS,
  onReorder,
  className = "",
}: SpringReorderListProps) {
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const gripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const slotGhostRef = useRef<HTMLDivElement | null>(null);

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
  const elevatedIdxRef = useRef<number>(-1);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const maxSlotY = Math.max(0, (items.length - 1) * ROW_STEP);
  const listHeight =
    items.length > 0 ? items.length * ROW_H + (items.length - 1) * ROW_GAP : 0;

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
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const syncTargetsFromOrder = useCallback(() => {
    const order = orderRef.current;
    for (let slot = 0; slot < order.length; slot++) {
      const itemIdx = order[slot];
      const p = physicsRef.current[itemIdx];
      if (p) {
        p.targetY = slot * ROW_STEP;
      }
    }
  }, []);

  const paintAll = useCallback(() => {
    const g = ghostRef.current;
    if (slotGhostRef.current) {
      slotGhostRef.current.style.transform = \`translate3d(0, \${g.y.toFixed(2)}px, 0)\`;
      slotGhostRef.current.style.opacity = clamp(g.opacity, 0, 1).toFixed(3);
    }

    for (let i = 0; i < items.length; i++) {
      const p = physicsRef.current[i];
      const el = itemRefs.current[i];
      const grip = gripRefs.current[i];
      if (!el || !p) continue;

      el.style.transform = \`translate3d(0, \${p.y.toFixed(2)}px, 0) scale(\${p.scale.toFixed(4)}) rotate(\${p.rotate.toFixed(3)}deg)\`;
      el.style.backgroundColor = p.lift > 0.01 ? mixCardTone(p.lift) : "";
      el.style.zIndex = i === elevatedIdxRef.current ? "20" : "10";

      if (grip) {
        grip.style.opacity = (0.48 + clamp(p.lift, 0, 1) * 0.52).toFixed(3);
      }
    }
  }, [items.length]);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current === 0 ? 1 / 60 : Math.min((now - lastTimeRef.current) / 1000, 0.032);
      lastTimeRef.current = now;

      let anyMoving = false;
      const g = ghostRef.current;

      if (reducedRef.current) {
        g.y = g.targetY;
        g.yVel = 0;
        g.opacity = g.targetOpacity;
        g.opacityVel = 0;

        for (let i = 0; i < items.length; i++) {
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
        if (
          elevatedIdxRef.current >= 0 &&
          !physicsRef.current[elevatedIdxRef.current]?.dragging
        ) {
          elevatedIdxRef.current = -1;
        }
        paintAll();
        rafRef.current = 0;
        return;
      }

      const gy = stepSpring(g.y, g.yVel, g.targetY, 440, 30, dt);
      g.y = gy[0];
      g.yVel = gy[1];
      const go = stepSpring(g.opacity, g.opacityVel, g.targetOpacity, 360, 28, dt);
      g.opacity = go[0];
      g.opacityVel = go[1];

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

      for (let i = 0; i < items.length; i++) {
        const p = physicsRef.current[i];
        if (!p) continue;

        if (!p.dragging) {
          const ny = stepSpring(p.y, p.yVel, p.targetY, 420, 29, dt);
          p.y = ny[0];
          p.yVel = ny[1];
        }

        const sc = stepSpring(p.scale, p.scaleVel, p.targetScale, 460, 27, dt);
        p.scale = sc[0];
        p.scaleVel = sc[1];

        const rt = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 24, dt);
        p.rotate = rt[0];
        p.rotateVel = rt[1];

        const lf = stepSpring(p.lift, p.liftVel, p.targetLift, 380, 28, dt);
        p.lift = lf[0];
        p.liftVel = lf[1];

        const settled =
          !p.dragging &&
          Math.abs(p.y - p.targetY) < 0.12 &&
          Math.abs(p.yVel) < 0.6 &&
          Math.abs(p.scale - p.targetScale) < 0.0008 &&
          Math.abs(p.scaleVel) < 0.005 &&
          Math.abs(p.rotate - p.targetRotate) < 0.01 &&
          Math.abs(p.rotateVel) < 0.05 &&
          Math.abs(p.lift - p.targetLift) < 0.008 &&
          Math.abs(p.liftVel) < 0.04;

        if (!settled) {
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
  }, [items.length, paintAll]);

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
      const clampedSlot = clamp(desiredSlot, 0, items.length - 1);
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
    [items.length, syncTargetsFromOrder]
  );

  const emitOrder = useCallback(() => {
    if (!onReorder) return;
    onReorder(orderRef.current.map((idx) => items[idx]));
  }, [items, onReorder]);

  const handlePointerDown = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

      const p = physicsRef.current[itemIdx];
      if (!p) return;
      const slot = orderRef.current.indexOf(itemIdx);
      elevatedIdxRef.current = itemIdx;
      p.dragging = true;
      p.targetScale = reducedRef.current ? 1 : 1.032;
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

      setDraggingId(items[itemIdx].id);
      kickLoop();
    },
    [items, kickLoop]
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
      if (nextY < 0) {
        nextY = nextY * 0.28;
      } else if (nextY > maxSlotY) {
        nextY = maxSlotY + (nextY - maxSlotY) * 0.28;
      }

      p.y = nextY;
      p.yVel = 0;
      p.targetRotate = clamp(d.velY * 0.0014, -1.35, 1.35);

      const desiredSlot = clamp(Math.round(nextY / ROW_STEP), 0, items.length - 1);
      if (moveItemToSlot(itemIdx, desiredSlot)) {
        kickLoop();
      }
      paintAll();
    },
    [items.length, kickLoop, maxSlotY, moveItemToSlot, paintAll]
  );

  const endPointerDrag = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.itemIdx !== itemIdx || d.pointerId !== e.pointerId) return;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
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
      setLiveStatus(\`Moved \${items[itemIdx].label} to position \${finalSlot + 1} of \${items.length}\`);
      emitOrder();
      kickLoop();
    },
    [emitOrder, items, kickLoop, syncTargetsFromOrder]
  );

  const handleKeyDown = useCallback(
    (itemIdx: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();

      const currentSlot = orderRef.current.indexOf(itemIdx);
      const nextSlot = clamp(
        currentSlot + (e.key === "ArrowUp" ? -1 : 1),
        0,
        items.length - 1
      );
      if (nextSlot === currentSlot) return;

      elevatedIdxRef.current = itemIdx;
      const p = physicsRef.current[itemIdx];
      if (p) p.scaleVel = 1.1;
      moveItemToSlot(itemIdx, nextSlot);
      setLiveStatus(\`Moved \${items[itemIdx].label} to position \${nextSlot + 1} of \${items.length}\`);
      emitOrder();
      kickLoop();
    },
    [emitOrder, items, kickLoop, moveItemToSlot]
  );

  return (
    <div
      role="list"
      aria-label="Reorderable task list. Drag or use Up and Down arrow keys to reorder."
      className={\`relative w-[262px] max-w-full select-none \${className}\`}
      style={{ height: \`\${listHeight}px\` }}
    >
      <div
        ref={slotGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 left-0 z-0 h-[42px] rounded-[12px] bg-[#181818] opacity-0 will-change-transform"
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
            tabIndex={0}
            aria-label={\`\${item.label}\${item.tag ? \`, \${item.tag}\` : ""}. Press Up or Down arrow to reorder.\`}
            onPointerDown={(e) => handlePointerDown(idx, e)}
            onPointerMove={(e) => handlePointerMove(idx, e)}
            onPointerUp={(e) => endPointerDrag(idx, e)}
            onPointerCancel={(e) => endPointerDrag(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className={\`group absolute top-0 right-0 left-0 z-10 flex h-[42px] touch-none items-center gap-[9px] rounded-[12px] bg-[#1E1E1E] px-[11px] transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 motion-reduce:transition-none \${
              isDragging
                ? "cursor-grabbing"
                : "cursor-grab [@media(hover:hover)]:hover:bg-[#242424]"
            }\`}
          >
            <span
              ref={(el) => {
                gripRefs.current[idx] = el;
              }}
              aria-hidden="true"
              className="inline-flex h-[16px] w-[14px] shrink-0 items-center justify-center text-[#A3A3A3] opacity-50 transition-opacity duration-150 [@media(hover:hover)]:group-hover:opacity-90"
            >
              <GripVertical className="h-[13.5px] w-[13.5px]" strokeWidth={2} />
            </span>

            <span className="min-w-0 flex-1 truncate text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#F0F0F0]">
              {item.label}
            </span>

            {item.tag ? (
              <span className="shrink-0 rounded-full bg-[#272727] px-[8px] py-[3.5px] text-[10.5px] leading-none font-medium tracking-[-0.005em] text-[#9A9A9A]">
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
`,
};
