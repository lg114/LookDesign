"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  Check,
  Download,
  Link2,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type ToastKind = "success" | "neutral" | "info" | "warning";

interface ToastTemplate {
  title: string;
  detail: string;
  kind: ToastKind;
  icon: "check" | "link" | "shield" | "download" | "alert";
}

interface ToastItem extends ToastTemplate {
  uid: number;
  dismissing?: boolean;
}

interface ToastPhysics {
  x: number;
  xVel: number;
  targetX: number;
  y: number;
  yVel: number;
  targetY: number;
  scale: number;
  scaleVel: number;
  targetScale: number;
  rotate: number;
  rotateVel: number;
  targetRotate: number;
  opacity: number;
  opacityVel: number;
  targetOpacity: number;
  tone: number; // 0 dark back (#181818) -> 1 crisp front (#262626)
  toneVel: number;
  targetTone: number;
  dragging: boolean;
  dismissing: boolean;
}

const TEMPLATES: readonly ToastTemplate[] = [
  {
    title: "Deploy succeeded",
    detail: "Production is live",
    kind: "success",
    icon: "check",
  },
  {
    title: "Link copied",
    detail: "Share URL ready",
    kind: "neutral",
    icon: "link",
  },
  {
    title: "Token rotated",
    detail: "Previous key expires soon",
    kind: "info",
    icon: "shield",
  },
  {
    title: "Export ready",
    detail: "Design tokens saved",
    kind: "neutral",
    icon: "download",
  },
  {
    title: "Sync paused",
    detail: "Reconnecting shortly",
    kind: "warning",
    icon: "alert",
  },
];

const CARD_H = 46;
const EXPAND_GAP = 7;
const EXPAND_STEP = CARD_H + EXPAND_GAP; // 53px
const STACK_BASE_Y = 82; // Vertically centered 3-card stack (y = 64..128)
const STACK_PEEK = 9;
const MAX_VISIBLE = 3;
const DISMISS_DRAG_PX = 72;
const FLICK_VEL_X = 480;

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

function getSlotTargets(depth: number, expanded: boolean) {
  if (depth >= MAX_VISIBLE) {
    return {
      y: expanded ? -14 : STACK_BASE_Y - STACK_PEEK * 2.6,
      scale: expanded ? 0.94 : 0.82,
      opacity: 0,
      tone: 0,
    };
  }
  if (expanded) {
    // depth 0 (newest) sits at bottom (106), depth 1 at 53, depth 2 at 0
    return {
      y: (MAX_VISIBLE - 1 - depth) * EXPAND_STEP,
      scale: 1,
      opacity: 1,
      tone: clamp(1 - depth * 0.16, 0.65, 1),
    };
  }
  return {
    y: STACK_BASE_Y - depth * STACK_PEEK,
    scale: 1 - depth * 0.06,
    opacity: depth === 0 ? 1 : depth === 1 ? 0.92 : 0.78,
    tone: depth === 0 ? 1 : depth === 1 ? 0.5 : 0.12,
  };
}

function surfaceColorFromTone(tone: number): string {
  // #181818 (24) -> #262626 (38)
  const v = Math.round(24 + clamp(tone, 0, 1) * 14);
  return `rgb(${v}, ${v}, ${v})`;
}

function ToastBadge({ icon, kind }: { icon: ToastTemplate["icon"]; kind: ToastKind }) {
  const toneClass =
    kind === "success"
      ? "bg-[#1C3327] text-[#34D399]"
      : kind === "info"
        ? "bg-[#1D2A3A] text-[#60A5FA]"
        : kind === "warning"
          ? "bg-[#332A19] text-[#FBBF24]"
          : "bg-[#313131] text-[#E5E5E5]";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full ${toneClass}`}
    >
      {icon === "check" ? (
        <Check className="h-[12.5px] w-[12.5px]" strokeWidth={2.5} />
      ) : icon === "link" ? (
        <Link2 className="h-[12.5px] w-[12.5px]" strokeWidth={2.1} />
      ) : icon === "shield" ? (
        <ShieldCheck className="h-[13px] w-[13px]" strokeWidth={2.1} />
      ) : icon === "download" ? (
        <Download className="h-[12.5px] w-[12.5px]" strokeWidth={2.2} />
      ) : (
        <AlertCircle className="h-[13px] w-[13px]" strokeWidth={2.1} />
      )}
    </span>
  );
}

function createInitialToasts(): ToastItem[] {
  // index 0 is newest (front of stack)
  return [
    { ...TEMPLATES[0], uid: 3 },
    { ...TEMPLATES[1], uid: 2 },
    { ...TEMPLATES[2], uid: 1 },
  ];
}

function createInitialPhysicsMap(list: ToastItem[]): Map<number, ToastPhysics> {
  const map = new Map<number, ToastPhysics>();
  list.forEach((item, depth) => {
    const t = getSlotTargets(depth, false);
    map.set(item.uid, {
      x: 0,
      xVel: 0,
      targetX: 0,
      y: t.y,
      yVel: 0,
      targetY: t.y,
      scale: t.scale,
      scaleVel: 0,
      targetScale: t.scale,
      rotate: 0,
      rotateVel: 0,
      targetRotate: 0,
      opacity: t.opacity,
      opacityVel: 0,
      targetOpacity: t.opacity,
      tone: t.tone,
      toneVel: 0,
      targetTone: t.tone,
      dragging: false,
      dismissing: false,
    });
  });
  return map;
}

export function StackedToastDeck({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [toasts, setToasts] = useState<ToastItem[]>(() => createInitialToasts());
  const [expanded, setExpanded] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // Imperative DOM refs keyed by toast uid (zero JSX inline style conflict with rAF)
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const physicsRef = useRef<Map<number, ToastPhysics>>(
    createInitialPhysicsMap(createInitialToasts())
  );
  const toastsRef = useRef<ToastItem[]>(toasts);
  const expandedRef = useRef(expanded);
  const nextUidRef = useRef(4);
  const templateCursorRef = useRef(3);

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const prevInteractiveRef = useRef(interactive);

  const dragRef = useRef({
    active: false,
    uid: -1,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTs: 0,
    velX: 0,
    lockedAxis: "" as "" | "x" | "y",
    moved: false,
  });

  const demoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    toastsRef.current = toasts;
  }, [toasts]);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const syncTargets = useCallback((list: ToastItem[], isExpanded: boolean) => {
    let activeDepth = 0;
    for (const item of list) {
      const p = physicsRef.current.get(item.uid);
      if (!p) continue;
      if (p.dismissing) continue;

      const t = getSlotTargets(activeDepth, isExpanded);
      p.targetY = t.y;
      p.targetScale = t.scale;
      p.targetOpacity = t.opacity;
      p.targetTone = t.tone;
      if (!p.dragging) {
        p.targetX = 0;
        p.targetRotate = 0;
      }
      activeDepth += 1;
    }
  }, []);

  const paintAll = useCallback(() => {
    const list = toastsRef.current;
    const total = list.length;

    for (let i = 0; i < total; i++) {
      const item = list[i];
      const el = cardRefs.current.get(item.uid);
      const p = physicsRef.current.get(item.uid);
      if (!el || !p) continue;

      const dragFade = p.dragging ? clamp(1 - Math.abs(p.x) / 210, 0.2, 1) : 1;
      const finalOpacity = clamp(p.opacity * dragFade, 0, 1);

      el.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(2)}deg)`;
      el.style.opacity = finalOpacity.toFixed(3);
      el.style.backgroundColor = surfaceColorFromTone(p.tone);
      el.style.zIndex = p.dragging ? "40" : String(Math.max(1, 30 - i));
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      const list = toastsRef.current;
      let anyMoving = false;
      const toPrune: number[] = [];

      for (let i = 0; i < list.length; i++) {
        const uid = list[i].uid;
        const p = physicsRef.current.get(uid);
        if (!p) continue;

        if (reducedRef.current) {
          if (!p.dragging) {
            p.x = p.targetX;
            p.xVel = 0;
            p.rotate = p.targetRotate;
            p.rotateVel = 0;
          }
          p.y = p.targetY;
          p.yVel = 0;
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.opacity = p.targetOpacity;
          p.opacityVel = 0;
          p.tone = p.targetTone;
          p.toneVel = 0;

          if (p.dismissing || p.targetOpacity === 0) {
            toPrune.push(uid);
          }
          continue;
        }

        if (!p.dragging) {
          const xK = p.dismissing ? 240 : 380;
          const xC = p.dismissing ? 26 : 28;
          const nx = stepSpring(p.x, p.xVel, p.targetX, xK, xC, dt);
          p.x = nx[0];
          p.xVel = nx[1];

          const nr = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 26, dt);
          p.rotate = nr[0];
          p.rotateVel = nr[1];
        }

        const ny = stepSpring(p.y, p.yVel, p.targetY, 360, 28, dt);
        p.y = ny[0];
        p.yVel = ny[1];

        const ns = stepSpring(p.scale, p.scaleVel, p.targetScale, 380, 28, dt);
        p.scale = ns[0];
        p.scaleVel = ns[1];

        const no = stepSpring(p.opacity, p.opacityVel, p.targetOpacity, 300, 26, dt);
        p.opacity = no[0];
        p.opacityVel = no[1];

        const nt = stepSpring(p.tone, p.toneVel, p.targetTone, 320, 27, dt);
        p.tone = nt[0];
        p.toneVel = nt[1];

        const settled =
          !p.dragging &&
          Math.abs(p.x - p.targetX) < 0.2 &&
          Math.abs(p.xVel) < 1 &&
          Math.abs(p.y - p.targetY) < 0.15 &&
          Math.abs(p.yVel) < 0.8 &&
          Math.abs(p.scale - p.targetScale) < 0.001 &&
          Math.abs(p.scaleVel) < 0.006 &&
          Math.abs(p.rotate - p.targetRotate) < 0.02 &&
          Math.abs(p.rotateVel) < 0.1 &&
          Math.abs(p.opacity - p.targetOpacity) < 0.01 &&
          Math.abs(p.opacityVel) < 0.05 &&
          Math.abs(p.tone - p.targetTone) < 0.01;

        if (!settled) {
          anyMoving = true;
        } else {
          p.x = p.targetX;
          p.xVel = 0;
          p.y = p.targetY;
          p.yVel = 0;
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.rotate = p.targetRotate;
          p.rotateVel = 0;
          p.opacity = p.targetOpacity;
          p.opacityVel = 0;
          p.tone = p.targetTone;
          p.toneVel = 0;

          if (p.dismissing || p.targetOpacity === 0) {
            toPrune.push(uid);
          }
        }
      }

      paintAll();

      if (toPrune.length > 0) {
        const pruneSet = new Set(toPrune);
        const remaining = toastsRef.current.filter((item) => !pruneSet.has(item.uid));
        for (const uid of toPrune) {
          physicsRef.current.delete(uid);
          cardRefs.current.delete(uid);
        }
        toastsRef.current = remaining;
        setToasts(remaining);
      }

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintAll]);

  // Synchronously apply positions whenever React mounts/unmounts a toast node
  useLayoutEffect(() => {
    paintAll();
  }, [toasts, paintAll]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const setDeckExpanded = useCallback(
    (next: boolean) => {
      if (expandedRef.current === next) return;
      expandedRef.current = next;
      setExpanded(next);
      syncTargets(toastsRef.current, next);
      kickLoop();
    },
    [kickLoop, syncTargets]
  );

  const pushToast = useCallback(
    (announce = false) => {
      const tpl = TEMPLATES[templateCursorRef.current % TEMPLATES.length];
      templateCursorRef.current += 1;
      const uid = nextUidRef.current++;
      const newItem: ToastItem = { ...tpl, uid };

      const target = getSlotTargets(0, expandedRef.current);
      physicsRef.current.set(uid, {
        x: 0,
        xVel: 0,
        targetX: 0,
        y: reducedRef.current ? target.y : target.y + 28,
        yVel: 0,
        targetY: target.y,
        scale: reducedRef.current ? target.scale : 0.92,
        scaleVel: 0,
        targetScale: target.scale,
        rotate: 0,
        rotateVel: 0,
        targetRotate: 0,
        opacity: reducedRef.current ? target.opacity : 0,
        opacityVel: 0,
        targetOpacity: target.opacity,
        tone: target.tone,
        toneVel: 0,
        targetTone: target.tone,
        dragging: false,
        dismissing: false,
      });

      const nextList = [newItem, ...toastsRef.current];
      toastsRef.current = nextList;
      setToasts(nextList);
      syncTargets(nextList, expandedRef.current);
      if (announce) setLiveStatus(`Notification: ${tpl.title}`);
      kickLoop();
    },
    [kickLoop, syncTargets]
  );

  const dismissToast = useCallback(
    (uid: number, direction: 1 | -1 = 1, initialVelX = 0, announce = false) => {
      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;

      const item = toastsRef.current.find((t) => t.uid === uid);
      p.dismissing = true;
      p.dragging = false;
      p.targetX = direction * 290;
      p.xVel = initialVelX !== 0 ? initialVelX : direction * 380;
      p.targetRotate = direction * 6;
      p.targetOpacity = 0;

      const updatedList = toastsRef.current.map((t) =>
        t.uid === uid ? { ...t, dismissing: true } : t
      );
      toastsRef.current = updatedList;
      setToasts(updatedList);

      // Collapse smoothly if no active toasts remain
      const remainingActive = updatedList.filter((t) => !t.dismissing);
      if (remainingActive.length === 0 && expandedRef.current) {
        expandedRef.current = false;
        setExpanded(false);
      }

      syncTargets(updatedList, expandedRef.current);
      if (announce && item) setLiveStatus(`Dismissed ${item.title}`);
      kickLoop();
    },
    [kickLoop, syncTargets]
  );

  // Clean up drags & reset state when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      dragRef.current.uid = -1;
      setLiveStatus("");
      const fresh = createInitialToasts();
      physicsRef.current = createInitialPhysicsMap(fresh);
      toastsRef.current = fresh;
      expandedRef.current = false;
      setExpanded(false);
      setToasts(fresh);
      kickLoop();
    }
  }, [interactive, kickLoop]);

  // Autonomous showcase: stacked -> expand -> fling front toast -> push fresh toast -> collapse -> loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        const fresh = createInitialToasts();
        physicsRef.current = createInitialPhysicsMap(fresh);
        toastsRef.current = fresh;
        expandedRef.current = false;
        setExpanded(false);
        setToasts(fresh);
        kickLoop();
      }
      return;
    }

    let active = true;
    const schedule = (fn: () => void, ms: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runStep = (stage: number) => {
      if (!active) return;
      if (stage === 0) {
        setDeckExpanded(true);
        schedule(() => runStep(1), 1150);
      } else if (stage === 1) {
        const front = toastsRef.current.find((t) => !t.dismissing);
        if (front) dismissToast(front.uid, 1, 420, false);
        schedule(() => runStep(2), 950);
      } else if (stage === 2) {
        pushToast(false);
        schedule(() => runStep(3), 1050);
      } else {
        setDeckExpanded(false);
        schedule(() => runStep(0), 1350);
      }
    };

    schedule(() => runStep(0), 820);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, dismissToast, kickLoop, pushToast, setDeckExpanded]);

  // Pointer handlers on individual toast cards: horizontal fling-to-dismiss OR tap-to-expand
  const handleCardPointerDown = useCallback(
    (uid: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;

      e.stopPropagation();
      stopAutoDemo();
      capturePointer(e.currentTarget, e.pointerId);

      dragRef.current = {
        active: true,
        uid,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTs: performance.now(),
        velX: 0,
        lockedAxis: "",
        moved: false,
      };
    },
    [stopAutoDemo]
  );

  const handleCardPointerMove = useCallback(
    (uid: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.uid !== uid || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (!d.lockedAxis) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        d.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      }
      if (d.lockedAxis !== "x") return;

      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;

      d.moved = true;
      p.dragging = true;

      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVel = ((e.clientX - d.lastX) / dtMs) * 1000;
      d.velX = d.velX * 0.45 + instantVel * 0.55;
      d.lastX = e.clientX;
      d.lastTs = now;

      p.x = dx;
      p.xVel = 0;
      p.rotate = clamp(dx * 0.042, -6.5, 6.5);
      p.rotateVel = 0;

      paintAll();
    },
    [paintAll]
  );

  const endCardDrag = useCallback(
    (uid: number, e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.uid !== uid || d.pointerId !== e.pointerId) return;

      releasePointer(e.currentTarget, e.pointerId);
      d.active = false;
      d.uid = -1;
      d.pointerId = -1;

      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;

      p.dragging = false;

      // Tap without drag toggles expanded stack cleanly (great for touch & click)
      if (!d.moved) {
        if (!expandedRef.current) {
          setDeckExpanded(true);
        }
        return;
      }

      if (cancelled) {
        p.targetX = 0;
        p.targetRotate = 0;
        kickLoop();
        return;
      }

      const crossedDist = Math.abs(p.x) >= DISMISS_DRAG_PX;
      const fastFlick = Math.abs(d.velX) >= FLICK_VEL_X && Math.abs(p.x) >= 24;

      if (crossedDist || fastFlick) {
        const dir: 1 | -1 = (fastFlick ? d.velX : p.x) >= 0 ? 1 : -1;
        dismissToast(uid, dir, clamp(d.velX, -950, 950), true);
        return;
      }

      p.targetX = 0;
      p.targetRotate = 0;
      kickLoop();
    },
    [dismissToast, kickLoop, setDeckExpanded]
  );

  const activeCount = toasts.filter((t) => !t.dismissing).length;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none">
      <div className="relative flex w-[264px] max-w-full flex-col items-center">
        {/* Stacked / Expanded Toast Deck Arena */}
        <div
          role="region"
          aria-label="Notifications deck. Hover or click to expand, drag any card horizontally to dismiss."
          onPointerEnter={(e) => {
            if (!interactive || e.pointerType !== "mouse") return;
            stopAutoDemo();
            if (activeCount > 1) setDeckExpanded(true);
          }}
          onPointerLeave={(e) => {
            if (!interactive || e.pointerType !== "mouse") return;
            if (dragRef.current.active) return;
            setDeckExpanded(false);
          }}
          className="relative h-[152px] w-full"
        >
          {activeCount === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[12px] font-medium tracking-[-0.01em] text-[#808080]">
                All caught up
              </span>
            </div>
          ) : null}

          {toasts.map((item, idx) => {
            const isTopInteractive = expanded || idx === 0;
            return (
              <div
                key={item.uid}
                ref={(el) => {
                  if (el) cardRefs.current.set(item.uid, el);
                  else cardRefs.current.delete(item.uid);
                }}
                tabIndex={interactive && isTopInteractive ? 0 : -1}
                aria-hidden={!isTopInteractive || undefined}
                onPointerDown={(e) => handleCardPointerDown(item.uid, e)}
                onPointerMove={(e) => handleCardPointerMove(item.uid, e)}
                onPointerUp={(e) => endCardDrag(item.uid, e, false)}
                onPointerCancel={(e) => endCardDrag(item.uid, e, true)}
                onFocus={() => {
                  if (!interactive) return;
                  stopAutoDemo();
                  if (activeCount > 1) setDeckExpanded(true);
                }}
                onKeyDown={(e) => {
                  if (!interactive) return;
                  if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    stopAutoDemo();
                    dismissToast(item.uid, 1, 360, true);
                  } else if (e.key === "Escape" && expanded) {
                    e.preventDefault();
                    setDeckExpanded(false);
                  }
                }}
                className={`group absolute top-0 right-0 left-0 flex h-[46px] origin-bottom items-center gap-[10px] rounded-[13px] bg-[#252525] px-[11px] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 ${
                  interactive && isTopInteractive
                    ? "cursor-grab touch-pan-y active:cursor-grabbing"
                    : "pointer-events-none"
                }`}
              >
                <ToastBadge icon={item.icon} kind={item.kind} />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] leading-[1.3] font-medium tracking-[-0.01em] text-[#F2F2F2]">
                    {item.title}
                  </div>
                  <div className="mt-[1px] truncate text-[11px] leading-[1.25] tracking-[-0.005em] text-[#919191]">
                    {item.detail}
                  </div>
                </div>

                {/* Subtle quick-dismiss button visible on hover when expanded */}
                <button
                  type="button"
                  disabled={!interactive || !expanded}
                  tabIndex={interactive && expanded ? 0 : -1}
                  aria-label={`Dismiss ${item.title}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!interactive) return;
                    stopAutoDemo();
                    dismissToast(item.uid, 1, 380, true);
                  }}
                  className={`inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[#8C8C8C] transition-[opacity,background-color,color] duration-150 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                    expanded
                      ? "opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:hover:bg-[#343434] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                      : "pointer-events-none opacity-0"
                  } ${interactive && expanded ? "cursor-pointer" : "pointer-events-none"}`}
                >
                  <X className="h-[12px] w-[12px]" strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Compact trigger pill to push fresh notifications */}
        <button
          type="button"
          disabled={!interactive}
          onClick={(e) => {
            e.stopPropagation();
            if (!interactive) return;
            stopAutoDemo();
            pushToast(true);
          }}
          className={`mt-[12px] inline-flex h-[28px] items-center gap-[5px] rounded-full bg-[#242424] px-[12px] text-[11.5px] font-medium tracking-[-0.01em] text-[#E5E5E5] transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
            interactive
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2F2F2F] [@media(hover:hover)]:hover:text-[#FAFAFA] active:scale-[0.96]"
              : "pointer-events-none"
          }`}
        >
          <Plus className="h-[12px] w-[12px]" strokeWidth={2.3} aria-hidden="true" />
          Push toast
        </button>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </div>
    </div>
  );
}
