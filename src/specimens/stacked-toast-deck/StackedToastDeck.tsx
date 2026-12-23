"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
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

export interface StackedToastDeckHandle {
  expand: () => void;
  collapse: () => void;
  dismissFront: (announce?: boolean) => void;
  push: (announce?: boolean) => void;
  reset: () => void;
}

export interface StackedToastDeckProps {
  templates?: readonly StackedToastTemplate[];
  showTrigger?: boolean;
  disabled?: boolean;
  onDismiss?: (toast: StackedToastTemplate) => void;
  onPush?: (toast: StackedToastTemplate) => void;
  className?: string;
  ref?: React.Ref<StackedToastDeckHandle>;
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

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(pos: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - pos) * k - vel * c) * dt;
  return [pos + nextVel * dt, nextVel];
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
  const pct = (clamp(tone, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--toast-front) ${pct}%, var(--toast-back))`;
}

function ToastBadge({ icon, kind }: { icon: StackedToastTemplate["icon"]; kind: StackedToastKind }) {
  const toneClass =
    kind === "success"
      ? "bg-[#E8F7EE] text-[#16A34A] dark:bg-[#1C3327] dark:text-[#34D399]"
      : kind === "info"
        ? "bg-[#E8F1FD] text-[#2563EB] dark:bg-[#1D2A3A] dark:text-[#60A5FA]"
        : kind === "warning"
          ? "bg-[#FEF3DC] text-[#D97706] dark:bg-[#332A19] dark:text-[#FBBF24]"
          : "bg-[#EFEFEF] text-[#333333] dark:bg-[#313131] dark:text-[#E5E5E5]";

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

function createInitialToasts(templates: readonly StackedToastTemplate[]): ToastItem[] {
  return [0, 1, 2].map((i) => ({ ...templates[i % templates.length], uid: 3 - i }));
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
  templates = DEFAULT_TEMPLATES,
  showTrigger = true,
  disabled = false,
  onDismiss,
  onPush,
  className = "",
  ref,
}: StackedToastDeckProps) {
  const safeTemplates = templates.length > 0 ? templates : DEFAULT_TEMPLATES;
  const [toasts, setToasts] = useState<ToastItem[]>(() => createInitialToasts(safeTemplates));
  const [expanded, setExpanded] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const physicsRef = useRef<Map<number, ToastPhysics>>(createInitialPhysicsMap(createInitialToasts(safeTemplates)));
  const toastsRef = useRef<ToastItem[]>(toasts);
  const expandedRef = useRef(expanded);
  const templatesRef = useRef(safeTemplates);
  const onDismissRef = useRef(onDismiss);
  const onPushRef = useRef(onPush);
  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);
  const nextUidRef = useRef(4);
  const templateCursorRef = useRef(3);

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
    templatesRef.current = safeTemplates;
    onDismissRef.current = onDismiss;
    onPushRef.current = onPush;
    disabledRef.current = disabled;
  }, [safeTemplates, onDismiss, onPush, disabled]);

  useEffect(() => {
    toastsRef.current = toasts;
  }, [toasts]);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    const total = list.length;

    for (let i = 0; i < total; i++) {
      const item = list[i];
      const el = cardRefs.current.get(item.uid);
      const p = physicsRef.current.get(item.uid);
      if (!el || !p) continue;

      const dragFade = p.dragging ? clamp(1 - Math.abs(p.x) / 210, 0.2, 1) : 1;
      const finalOpacity = clamp(p.opacity * dragFade, 0, 1);

      el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(2)}deg)`;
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
      const reduced = isReducedMotion();

      for (let i = 0; i < list.length; i++) {
        const uid = list[i].uid;
        const p = physicsRef.current.get(uid);
        if (!p) continue;

        if (reduced) {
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
          [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, xK, xC, dt);
          [p.rotate, p.rotateVel] = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 26, dt);
        }

        [p.y, p.yVel] = stepSpring(p.y, p.yVel, p.targetY, 360, 28, dt);
        [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.targetScale, 380, 28, dt);
        [p.opacity, p.opacityVel] = stepSpring(p.opacity, p.opacityVel, p.targetOpacity, 300, 26, dt);
        [p.tone, p.toneVel] = stepSpring(p.tone, p.toneVel, p.targetTone, 320, 27, dt);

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

  const pushToast = useCallback(
    (announce = true) => {
      const pool = templatesRef.current;
      const tpl = pool[templateCursorRef.current % pool.length];
      templateCursorRef.current += 1;
      const uid = nextUidRef.current++;
      const newItem: ToastItem = { ...tpl, uid };
      const reduced = isReducedMotion();

      const target = getSlotTargets(0, expandedRef.current);
      physicsRef.current.set(uid, {
        x: 0,
        xVel: 0,
        targetX: 0,
        y: reduced ? target.y : target.y + 28,
        yVel: 0,
        targetY: target.y,
        scale: reduced ? target.scale : 0.92,
        scaleVel: 0,
        targetScale: target.scale,
        rotate: 0,
        rotateVel: 0,
        targetRotate: 0,
        opacity: reduced ? target.opacity : 0,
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
      onPushRef.current?.(tpl);
      kickLoop();
    },
    [kickLoop, syncTargets]
  );

  const dismissToast = useCallback(
    (uid: number, direction: 1 | -1 = 1, initialVelX = 0, announce = true) => {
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
        if (announce) setLiveStatus(`Dismissed ${item.title}`);
        onDismissRef.current?.(item);
      }
      kickLoop();
    },
    [kickLoop, syncTargets]
  );

  const resetDeck = useCallback(() => {
    dragRef.current.active = false;
    dragRef.current.uid = -1;
    setLiveStatus("");
    const fresh = createInitialToasts(templatesRef.current);
    physicsRef.current = createInitialPhysicsMap(fresh);
    toastsRef.current = fresh;
    expandedRef.current = false;
    setExpanded(false);
    setToasts(fresh);
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      resetDeck();
    }
  }, [disabled, resetDeck]);

  useImperativeHandle(
    ref,
    () => ({
      expand: () => setDeckExpanded(true),
      collapse: () => setDeckExpanded(false),
      dismissFront: (announce = false) => {
        const front = toastsRef.current.find((t) => !t.dismissing);
        if (front) dismissToast(front.uid, 1, 420, announce);
      },
      push: (announce = false) => pushToast(announce),
      reset: resetDeck,
    }),
    [dismissToast, pushToast, resetDeck, setDeckExpanded]
  );

  const handleCardPointerDown = useCallback((uid: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;

    const p = physicsRef.current.get(uid);
    if (!p || p.dismissing) return;

    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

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
  }, []);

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
      } catch {}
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
    <div
      className={`relative flex w-[264px] max-w-full flex-col items-center select-none [--toast-back:#EBEBEB] [--toast-front:#FFFFFF] dark:[--toast-back:#181818] dark:[--toast-front:#262626] ${className}`}
    >
      <div
        role="region"
        aria-label="Notifications deck. Hover or click to expand, drag any card horizontally to dismiss."
        onPointerEnter={(e) => {
          if (disabled || e.pointerType !== "mouse") return;
          if (activeCount > 1) setDeckExpanded(true);
        }}
        onPointerLeave={(e) => {
          if (disabled || e.pointerType !== "mouse" || dragRef.current.active) return;
          setDeckExpanded(false);
        }}
        className="relative h-[152px] w-full"
      >
        {activeCount === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] font-medium tracking-[-0.01em] text-[#737373] dark:text-[#808080]">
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
              tabIndex={!disabled && isTopInteractive ? 0 : -1}
              aria-hidden={!isTopInteractive || undefined}
              onPointerDown={(e) => handleCardPointerDown(item.uid, e)}
              onPointerMove={(e) => handleCardPointerMove(item.uid, e)}
              onPointerUp={(e) => endCardDrag(item.uid, e, false)}
              onPointerCancel={(e) => endCardDrag(item.uid, e, true)}
              onFocus={() => {
                if (disabled) return;
                if (activeCount > 1) setDeckExpanded(true);
              }}
              onKeyDown={(e) => {
                if (disabled) return;
                if (e.key === "Delete" || e.key === "Backspace") {
                  e.preventDefault();
                  dismissToast(item.uid, 1, 360, true);
                } else if (e.key === "Escape" && expanded) {
                  e.preventDefault();
                  setDeckExpanded(false);
                }
              }}
              className={`group absolute top-0 right-0 left-0 flex h-[46px] origin-bottom items-center gap-[10px] rounded-[13px] bg-[#FFFFFF] px-[11px] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:bg-[#252525] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${
                !disabled && isTopInteractive
                  ? "cursor-grab touch-pan-y active:cursor-grabbing"
                  : "pointer-events-none"
              }`}
            >
              <ToastBadge icon={item.icon} kind={item.kind} />

              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] leading-[1.3] font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F2F2F2]">
                  {item.title}
                </div>
                <div className="mt-[1px] truncate text-[11px] leading-[1.25] tracking-[-0.005em] text-[#666666] dark:text-[#919191]">
                  {item.detail}
                </div>
              </div>

              <button
                type="button"
                disabled={disabled || !expanded}
                tabIndex={!disabled && expanded ? 0 : -1}
                aria-label={`Dismiss ${item.title}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  dismissToast(item.uid, 1, 380, true);
                }}
                className={`inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[#737373] transition-[opacity,background-color,color] duration-150 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#8C8C8C] dark:focus-visible:outline-white/75 ${
                  expanded
                    ? "opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:hover:bg-[#EBEBEB] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#343434] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                    : "pointer-events-none opacity-0"
                } ${!disabled && expanded ? "cursor-pointer" : "pointer-events-none"}`}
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
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            pushToast(true);
          }}
          className={`mt-[12px] inline-flex h-[26px] items-center gap-[5px] rounded-full bg-transparent px-[10px] text-[11.5px] font-medium tracking-[-0.01em] text-[#666666] transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#909090] dark:focus-visible:outline-white/75 ${
            disabled
              ? "pointer-events-none"
              : "cursor-pointer [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-white/[0.07] dark:[@media(hover:hover)]:hover:text-[#F0F0F0] active:scale-[0.96]"
          }`}
        >
          <Plus className="h-[11.5px] w-[11.5px]" strokeWidth={2} aria-hidden="true" />
          Push toast
        </button>
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
