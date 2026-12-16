import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Stacked Toast Deck (Sonner / Vercel / Linear style) where up to 3 notifications rest in a compact 3-layer perspective stack (scaled 1.00 / 0.94 / 0.88 and stepped in flat dark grey tones #262626 -> #181818), spring open cleanly into an equal-spaced list on hover/click/focus, support bidirectional horizontal drag-and-fling dismissal with remaining cards springing into place, and allow pushing new toasts from below with smooth overflow fade-out. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing notification/toast provider or portal placement, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this as a fixed bottom-right global toaster with an imperative toast() queue or as an inline demo/preview component, and (b) whether to add auto-dismiss timers (paused while expanded/hovered) in addition to manual swipe/click dismissal. Wait for my go-ahead.

1. Pure-Flat Perspective Stack & Expanded List (zero borders, zero drop shadows)
- Deck arena (w-[264px] max-w-full, h-[152px], relative) + optional compact "Push toast" trigger pill (h-[28px] rounded-full bg-[#242424] text-[#E5E5E5]) below:
  - Each toast card (h-[46px], rounded-[13px], px-[11px], origin-bottom, absolute top-0 left-0 right-0):
    - Compact 24×24px semantic icon badge (success emerald #34D399 on #1C3327, info sky #60A5FA on #1D2A3A, warning amber #FBBF24 on #332A19, neutral #E5E5E5 on #313131), crisp title (#F2F2F2), detail (#919191, WCAG AA), and hover-only quick dismiss X button when expanded.
  - Collapsed (stacked) geometry: depth 0..2 sit at y = 82 - depth * 9px, scale = 1 - depth * 0.06, opacity = 1 / 0.92 / 0.78, flat surface tone interpolating #262626 -> #181818; depth >= 3 fades cleanly to opacity 0 behind the stack and is pruned once settled.
  - Expanded geometry (hover / tap / focus): depth 0..2 fan out cleanly to y = (2 - depth) * 53px (0, 53, 106px) at scale 1.00 and opacity 1.00.

2. Interruptible 2nd-Order Spring Physics, Fling-to-Dismiss & Accessibility
- Single demand-driven rAF loop drives every mounted toast's x (k=380 c=28 return, k=240 c=26 fling exit), y (k=360 c=28), scale (k=380 c=28), rotate (k=340 c=26), opacity (k=300 c=26), and surface tone (k=320 c=27; dt clamped <= 32ms; prunes dismissed/overflowed cards cleanly upon settling and stops at 0% CPU). Initialize imperative transforms/opacity in useLayoutEffect with zero JSX inline style conflicts.
- Bidirectional horizontal swipe (pointer capture + axis lock with touch-pan-y): dragging tilts the card (clamp(dx * 0.042, -6.5, 6.5)deg) and attenuates opacity; releasing past 72px or flicking faster than 480px/s launches the card off-screen (+/-290px) while remaining toasts immediately spring into their new slots. Keep the deck from collapsing mid-drag.
- Keyboard & a11y: focusing expands the deck, Delete/Backspace dismisses the focused toast, Escape collapses, dedicated sr-only role="status" aria-live="polite" announces push/dismiss events, and prefers-reduced-motion snaps cleanly.

3. Check
- Hovering or tapping expands the 3-card perspective stack cleanly into an equal-spaced list; dragging any card left or right past threshold flings it away while siblings glide smoothly into place; clicking "Push toast" springs a fresh notification from below and gracefully fades out the oldest overflow card.`,
  code: `"use client";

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

export type StackedToastKind = "success" | "neutral" | "info" | "warning";

export interface StackedToastTemplate {
  title: string;
  detail: string;
  kind: StackedToastKind;
  icon: "check" | "link" | "shield" | "download" | "alert";
}

export interface StackedToastDeckProps {
  templates?: readonly StackedToastTemplate[];
  showTrigger?: boolean;
  onDismiss?: (toast: StackedToastTemplate) => void;
  onPush?: (toast: StackedToastTemplate) => void;
  className?: string;
}

interface ToastItem extends StackedToastTemplate {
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
  tone: number;
  toneVel: number;
  targetTone: number;
  dragging: boolean;
  dismissing: boolean;
}

const DEFAULT_TEMPLATES: readonly StackedToastTemplate[] = [
  { title: "Deploy succeeded", detail: "Production is live", kind: "success", icon: "check" },
  { title: "Link copied", detail: "Share URL ready", kind: "neutral", icon: "link" },
  { title: "Token rotated", detail: "Previous key expires soon", kind: "info", icon: "shield" },
  { title: "Export ready", detail: "Design tokens saved", kind: "neutral", icon: "download" },
  { title: "Sync paused", detail: "Reconnecting shortly", kind: "warning", icon: "alert" },
];

const CARD_H = 46;
const EXPAND_GAP = 7;
const EXPAND_STEP = CARD_H + EXPAND_GAP;
const STACK_BASE_Y = 82;
const STACK_PEEK = 9;
const MAX_VISIBLE = 3;
const DISMISS_DRAG_PX = 72;
const FLICK_VEL_X = 480;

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
  const v = Math.round(24 + clamp(tone, 0, 1) * 14);
  return \`rgb(\${v}, \${v}, \${v})\`;
}

function ToastBadge({
  icon,
  kind,
}: {
  icon: StackedToastTemplate["icon"];
  kind: StackedToastKind;
}) {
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
      className={\`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full \${toneClass}\`}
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

function createInitialList(templates: readonly StackedToastTemplate[]): ToastItem[] {
  return templates.slice(0, 3).map((tpl, i) => ({ ...tpl, uid: 3 - i }));
}

function createPhysicsMap(list: ToastItem[]): Map<number, ToastPhysics> {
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
  templates = DEFAULT_TEMPLATES,
  showTrigger = true,
  onDismiss,
  onPush,
  className = "",
}: StackedToastDeckProps) {
  const [toasts, setToasts] = useState<ToastItem[]>(() => createInitialList(templates));
  const [expanded, setExpanded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const physicsRef = useRef<Map<number, ToastPhysics>>(
    createPhysicsMap(createInitialList(templates))
  );
  const toastsRef = useRef<ToastItem[]>(toasts);
  const expandedRef = useRef(expanded);
  const reducedRef = useRef(reducedMotion);
  const nextUidRef = useRef(4);
  const templateCursorRef = useRef(Math.min(3, templates.length));
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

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
      if (!p || p.dismissing) continue;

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
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const el = cardRefs.current.get(item.uid);
      const p = physicsRef.current.get(item.uid);
      if (!el || !p) continue;

      const dragFade = p.dragging ? clamp(1 - Math.abs(p.x) / 210, 0.2, 1) : 1;
      const finalOpacity = clamp(p.opacity * dragFade, 0, 1);

      el.style.transform = \`translate3d(\${p.x.toFixed(2)}px, \${p.y.toFixed(2)}px, 0) scale(\${p.scale.toFixed(4)}) rotate(\${p.rotate.toFixed(2)}deg)\`;
      el.style.opacity = finalOpacity.toFixed(3);
      el.style.backgroundColor = surfaceColorFromTone(p.tone);
      el.style.zIndex = p.dragging ? "40" : String(Math.max(1, 30 - i));
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current === 0 ? 1 / 60 : Math.min((now - lastTimeRef.current) / 1000, 0.032);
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
          if (p.dismissing || p.targetOpacity === 0) toPrune.push(uid);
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
          if (p.dismissing || p.targetOpacity === 0) toPrune.push(uid);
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

  useLayoutEffect(() => {
    paintAll();
  }, [toasts, paintAll]);

  useEffect(() => {
    return () => {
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

  const pushToast = useCallback(() => {
    if (templates.length === 0) return;
    const tpl = templates[templateCursorRef.current % templates.length];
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
    setLiveStatus(\`Notification: \${tpl.title}\`);
    onPush?.(tpl);
    kickLoop();
  }, [kickLoop, onPush, syncTargets, templates]);

  const dismissToast = useCallback(
    (uid: number, direction: 1 | -1 = 1, initialVelX = 0) => {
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

      const remainingActive = updatedList.filter((t) => !t.dismissing);
      if (remainingActive.length === 0 && expandedRef.current) {
        expandedRef.current = false;
        setExpanded(false);
      }

      syncTargets(updatedList, expandedRef.current);
      if (item) {
        setLiveStatus(\`Dismissed \${item.title}\`);
        onDismiss?.(item);
      }
      kickLoop();
    },
    [kickLoop, onDismiss, syncTargets]
  );

  const handleCardPointerDown = useCallback(
    (uid: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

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
    []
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

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      d.active = false;
      d.uid = -1;
      d.pointerId = -1;

      const p = physicsRef.current.get(uid);
      if (!p || p.dismissing) return;
      p.dragging = false;

      if (!d.moved) {
        if (!expandedRef.current) setDeckExpanded(true);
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
        dismissToast(uid, dir, clamp(d.velX, -950, 950));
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
    <div className={\`relative flex w-[264px] max-w-full flex-col items-center select-none \${className}\`}>
      <div
        role="region"
        aria-label="Notifications deck. Hover or click to expand, drag any card horizontally to dismiss."
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          if (activeCount > 1) setDeckExpanded(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse" || dragRef.current.active) return;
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
              tabIndex={isTopInteractive ? 0 : -1}
              aria-hidden={!isTopInteractive || undefined}
              onPointerDown={(e) => handleCardPointerDown(item.uid, e)}
              onPointerMove={(e) => handleCardPointerMove(item.uid, e)}
              onPointerUp={(e) => endCardDrag(item.uid, e, false)}
              onPointerCancel={(e) => endCardDrag(item.uid, e, true)}
              onFocus={() => {
                if (activeCount > 1) setDeckExpanded(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Delete" || e.key === "Backspace") {
                  e.preventDefault();
                  dismissToast(item.uid, 1, 360);
                } else if (e.key === "Escape" && expanded) {
                  e.preventDefault();
                  setDeckExpanded(false);
                }
              }}
              className={\`group absolute top-0 right-0 left-0 flex h-[46px] origin-bottom items-center gap-[10px] rounded-[13px] bg-[#252525] px-[11px] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 \${
                isTopInteractive
                  ? "cursor-grab touch-pan-y active:cursor-grabbing"
                  : "pointer-events-none"
              }\`}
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

              <button
                type="button"
                disabled={!expanded}
                tabIndex={expanded ? 0 : -1}
                aria-label={\`Dismiss \${item.title}\`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(item.uid, 1, 380);
                }}
                className={\`inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[#8C8C8C] transition-[opacity,background-color,color] duration-150 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                  expanded
                    ? "cursor-pointer opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:hover:bg-[#343434] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "pointer-events-none opacity-0"
                }\`}
              >
                <X className="h-[12px] w-[12px]" strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      {showTrigger ? (
        <button
          type="button"
          onClick={pushToast}
          className="mt-[12px] inline-flex h-[28px] cursor-pointer items-center gap-[5px] rounded-full bg-[#242424] px-[12px] text-[11.5px] font-medium tracking-[-0.01em] text-[#E5E5E5] transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 [@media(hover:hover)]:hover:bg-[#2F2F2F] [@media(hover:hover)]:hover:text-[#FAFAFA] active:scale-[0.96] motion-reduce:transition-none"
        >
          <Plus className="h-[12px] w-[12px]" strokeWidth={2.3} aria-hidden="true" />
          Push toast
        </button>
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
`,
};
