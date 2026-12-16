"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { GripVertical } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

interface ReorderItem {
  id: string;
  label: string;
  tag: string;
}

const ITEMS: readonly ReorderItem[] = [
  { id: "spring", label: "Spring physics", tag: "Motion" },
  { id: "type", label: "Type hierarchy", tag: "Type" },
  { id: "surface", label: "Surface tokens", tag: "Color" },
  { id: "focus", label: "Focus states", tag: "A11y" },
];

const ROW_H = 42;
const ROW_GAP = 6;
const ROW_STEP = ROW_H + ROW_GAP; // 48px
const MAX_SLOT_Y = (ITEMS.length - 1) * ROW_STEP;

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
  lift: number; // 0 resting <-> 1 lifted (drives pure-flat tonal elevation & z-index)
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
  // Pure-flat elevation: #1E1E1E (30) resting -> #2D2D2D (45) lifted
  const t = clamp(lift, 0, 1);
  const v = Math.round(30 + 15 * t);
  return `rgb(${v}, ${v}, ${v})`;
}

export function SpringReorderList({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const gripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const slotGhostRef = useRef<HTMLDivElement | null>(null);

  // Logical order mapping: order[slotIndex] = itemIndex
  const orderRef = useRef<number[]>(ITEMS.map((_, i) => i));
  const physicsRef = useRef<ItemPhysics[]>(ITEMS.map((_, i) => createInitialPhysics(i)));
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

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const prevInteractiveRef = useRef(interactive);

  // Pointer drag state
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

  // Autonomous demo scripted choreography state
  const demoRef = useRef({
    timerId: null as number | null,
    dragRafId: 0,
    step: 0,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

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
      slotGhostRef.current.style.transform = `translate3d(0, ${g.y.toFixed(2)}px, 0)`;
      slotGhostRef.current.style.opacity = clamp(g.opacity, 0, 1).toFixed(3);
    }

    for (let i = 0; i < ITEMS.length; i++) {
      const p = physicsRef.current[i];
      const el = itemRefs.current[i];
      const grip = gripRefs.current[i];
      if (!el || !p) continue;

      el.style.transform = `translate3d(0, ${p.y.toFixed(2)}px, 0) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(3)}deg)`;
      // Only override background when actively lifted so Tailwind hover stays crisp at rest
      el.style.backgroundColor = p.lift > 0.01 ? mixCardTone(p.lift) : "";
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

      if (reducedRef.current) {
        g.y = g.targetY;
        g.yVel = 0;
        g.opacity = g.targetOpacity;
        g.opacityVel = 0;

        for (let i = 0; i < ITEMS.length; i++) {
          const p = physicsRef.current[i];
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

      // Target slot ghost indicator spring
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

      for (let i = 0; i < ITEMS.length; i++) {
        const p = physicsRef.current[i];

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

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  const stopDemoTimers = useCallback(() => {
    if (demoRef.current.timerId !== null) {
      window.clearTimeout(demoRef.current.timerId);
      demoRef.current.timerId = null;
    }
    if (demoRef.current.dragRafId !== 0) {
      window.cancelAnimationFrame(demoRef.current.dragRafId);
      demoRef.current.dragRafId = 0;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopDemoTimers();
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [stopDemoTimers]);

  const moveItemToSlot = useCallback(
    (itemIdx: number, desiredSlot: number) => {
      const clampedSlot = clamp(desiredSlot, 0, ITEMS.length - 1);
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

  // Clean up drags & reset state when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      dragRef.current.itemIdx = -1;
      setDraggingId(null);
      setLiveStatus("");
      orderRef.current = ITEMS.map((_, i) => i);
      ghostRef.current.targetOpacity = 0;
      for (let i = 0; i < ITEMS.length; i++) {
        const p = physicsRef.current[i];
        p.dragging = false;
        p.targetY = i * ROW_STEP;
        p.targetScale = 1;
        p.targetRotate = 0;
        p.targetLift = 0;
      }
      kickLoop();
    }
  }, [interactive, kickLoop]);

  // Autonomous showcase: gently lifts a card, glides it across neighbors watching them spring aside, drops cleanly
  useEffect(() => {
    if (!runAutoDemo) {
      stopDemoTimers();
      if (!userTookControl) {
        orderRef.current = ITEMS.map((_, i) => i);
        ghostRef.current.targetOpacity = 0;
        for (let i = 0; i < ITEMS.length; i++) {
          const p = physicsRef.current[i];
          p.dragging = false;
          p.targetY = i * ROW_STEP;
          p.targetScale = 1;
          p.targetRotate = 0;
          p.targetLift = 0;
        }
        elevatedIdxRef.current = -1;
        setDraggingId(null);
        kickLoop();
      }
      return;
    }

    let active = true;

    const schedule = (fn: () => void, ms: number) => {
      demoRef.current.timerId = window.setTimeout(() => {
        demoRef.current.timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    // Choreographed moves: (fromSlot -> toSlot) alternating down and up so list flows organically
    const MOVES: ReadonlyArray<readonly [number, number]> = [
      [0, 2],
      [3, 1],
      [2, 0],
      [1, 3],
    ];

    const runMove = () => {
      if (!active) return;
      const [fromSlot, toSlot] = MOVES[demoRef.current.step % MOVES.length];
      demoRef.current.step += 1;

      const itemIdx = orderRef.current[fromSlot];
      const p = physicsRef.current[itemIdx];
      if (!p) return;

      if (reducedRef.current) {
        moveItemToSlot(itemIdx, toSlot);
        kickLoop();
        schedule(runMove, 1600);
        return;
      }

      // Lift phase
      elevatedIdxRef.current = itemIdx;
      p.dragging = true;
      p.targetScale = 1.032;
      p.targetLift = 1;
      ghostRef.current.y = fromSlot * ROW_STEP;
      ghostRef.current.targetY = fromSlot * ROW_STEP;
      ghostRef.current.targetOpacity = 1;
      kickLoop();

      const startY = fromSlot * ROW_STEP;
      const endY = toSlot * ROW_STEP;
      const direction = endY > startY ? 1 : -1;

      schedule(() => {
        if (!active || !p.dragging) return;
        const startTs = performance.now();
        const glideDuration = 820;

        const animateGlide = (now: number) => {
          if (!active || !p.dragging) return;
          const t = clamp((now - startTs) / glideDuration, 0, 1);
          const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          p.y = startY + (endY - startY) * eased;
          // Subtle velocity-shaped micro-tilt while gliding
          const bell = Math.sin(t * Math.PI);
          p.targetRotate = direction * bell * 0.9;

          const desiredSlot = clamp(Math.round(p.y / ROW_STEP), 0, ITEMS.length - 1);
          if (moveItemToSlot(itemIdx, desiredSlot)) {
            kickLoop();
          }
          paintAll();

          if (t < 1) {
            demoRef.current.dragRafId = window.requestAnimationFrame(animateGlide);
          } else {
            demoRef.current.dragRafId = 0;
            // Drop cleanly into target slot
            schedule(() => {
              if (!active) return;
              p.dragging = false;
              p.targetScale = 1;
              p.targetRotate = 0;
              p.targetLift = 0;
              ghostRef.current.targetOpacity = 0;
              syncTargetsFromOrder();
              kickLoop();
              schedule(runMove, 1300);
            }, 140);
          }
        };

        demoRef.current.dragRafId = window.requestAnimationFrame(animateGlide);
      }, 150);
    };

    schedule(runMove, 720);

    return () => {
      active = false;
      stopDemoTimers();
    };
  }, [
    runAutoDemo,
    userTookControl,
    kickLoop,
    moveItemToSlot,
    paintAll,
    stopDemoTimers,
    syncTargetsFromOrder,
  ]);

  // Pointer handlers for direct vertical drag-to-reorder
  const handlePointerDown = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.stopPropagation();
      stopAutoDemo();
      stopDemoTimers();
      capturePointer(e.currentTarget, e.pointerId);

      // Clear any previous demo drag flag cleanly
      for (let i = 0; i < ITEMS.length; i++) {
        physicsRef.current[i].dragging = false;
        physicsRef.current[i].targetScale = 1;
        physicsRef.current[i].targetRotate = 0;
        physicsRef.current[i].targetLift = 0;
      }

      const p = physicsRef.current[itemIdx];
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

      setDraggingId(ITEMS[itemIdx].id);
      kickLoop();
    },
    [stopAutoDemo, stopDemoTimers, kickLoop]
  );

  const handlePointerMove = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.itemIdx !== itemIdx || d.pointerId !== e.pointerId) return;

      const p = physicsRef.current[itemIdx];
      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVel = ((e.clientY - d.lastY) / dtMs) * 1000;
      d.velY = d.velY * 0.5 + instantVel * 0.5;
      d.lastY = e.clientY;
      d.lastTs = now;

      // Rubber-band vertical drag outside list bounds
      let nextY = d.baseY + (e.clientY - d.startY);
      if (nextY < 0) {
        nextY = nextY * 0.28;
      } else if (nextY > MAX_SLOT_Y) {
        nextY = MAX_SLOT_Y + (nextY - MAX_SLOT_Y) * 0.28;
      }

      p.y = nextY;
      p.yVel = 0;
      p.targetRotate = clamp(d.velY * 0.0014, -1.35, 1.35);

      const desiredSlot = clamp(Math.round(nextY / ROW_STEP), 0, ITEMS.length - 1);
      if (moveItemToSlot(itemIdx, desiredSlot)) {
        kickLoop();
      }
      paintAll();
    },
    [kickLoop, moveItemToSlot, paintAll]
  );

  const endPointerDrag = useCallback(
    (itemIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.itemIdx !== itemIdx || d.pointerId !== e.pointerId) return;

      releasePointer(e.currentTarget, e.pointerId);
      d.active = false;
      d.itemIdx = -1;
      d.pointerId = -1;

      const p = physicsRef.current[itemIdx];
      p.dragging = false;
      p.yVel = clamp(d.velY * 0.4, -460, 460);
      p.targetScale = 1;
      p.targetRotate = 0;
      p.targetLift = 0;
      ghostRef.current.targetOpacity = 0;

      syncTargetsFromOrder();
      setDraggingId(null);

      const finalSlot = orderRef.current.indexOf(itemIdx);
      setLiveStatus(`Moved ${ITEMS[itemIdx].label} to position ${finalSlot + 1} of ${ITEMS.length}`);
      kickLoop();
    },
    [kickLoop, syncTargetsFromOrder]
  );

  // Keyboard reordering via ArrowUp / ArrowDown (or Alt + Arrow) when row is focused
  const handleKeyDown = useCallback(
    (itemIdx: number, e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;

      e.preventDefault();
      stopAutoDemo();
      stopDemoTimers();

      const currentSlot = orderRef.current.indexOf(itemIdx);
      const nextSlot = clamp(
        currentSlot + (e.key === "ArrowUp" ? -1 : 1),
        0,
        ITEMS.length - 1
      );
      if (nextSlot === currentSlot) return;

      elevatedIdxRef.current = itemIdx;
      const p = physicsRef.current[itemIdx];
      p.scaleVel = 1.1; // Crisp tactile nudge on keyboard step
      moveItemToSlot(itemIdx, nextSlot);
      setLiveStatus(`Moved ${ITEMS[itemIdx].label} to position ${nextSlot + 1} of ${ITEMS.length}`);
      kickLoop();
    },
    [kickLoop, moveItemToSlot, stopAutoDemo, stopDemoTimers]
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        role="list"
        aria-label="Reorderable task list. Drag or use Up and Down arrow keys to reorder."
        className="relative h-[186px] w-[262px] max-w-full"
      >
        {/* Whisper-quiet target slot placeholder that springs beneath the active card */}
        <div
          ref={slotGhostRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 z-0 h-[42px] rounded-[12px] bg-[#181818] opacity-0 will-change-transform"
        />

        {ITEMS.map((item, idx) => {
          const isDragging = draggingId === item.id;
          return (
            <div
              key={item.id}
              role="listitem"
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              tabIndex={interactive ? 0 : -1}
              aria-label={`${item.label}, ${item.tag}. Press Up or Down arrow to reorder.`}
              onPointerDown={(e) => handlePointerDown(idx, e)}
              onPointerMove={(e) => handlePointerMove(idx, e)}
              onPointerUp={(e) => endPointerDrag(idx, e)}
              onPointerCancel={(e) => endPointerDrag(idx, e)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              className={`group absolute top-0 right-0 left-0 z-10 flex h-[42px] items-center gap-[9px] rounded-[12px] bg-[#1E1E1E] px-[11px] transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 motion-reduce:transition-none ${
                interactive
                  ? isDragging
                    ? "cursor-grabbing touch-none"
                    : "cursor-grab touch-none [@media(hover:hover)]:hover:bg-[#242424]"
                  : "pointer-events-none"
              }`}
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

              <span className="shrink-0 rounded-full bg-[#272727] px-[8px] py-[3.5px] text-[10.5px] leading-none font-medium tracking-[-0.005em] text-[#9A9A9A]">
                {item.tag}
              </span>
            </div>
          );
        })}

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </div>
    </div>
  );
}
