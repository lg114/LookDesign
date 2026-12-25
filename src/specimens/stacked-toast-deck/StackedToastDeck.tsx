"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Check, Download, Link2, Plus, ShieldCheck, X, type LucideIcon } from "lucide-react";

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
  x: number; xVel: number; targetX: number;
  y: number; yVel: number; targetY: number;
  scale: number; scaleVel: number; targetScale: number;
  rotate: number; rotateVel: number; targetRotate: number;
  opacity: number; opacityVel: number; targetOpacity: number;
  tone: number; toneVel: number; targetTone: number;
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

const BADGE_TONES: Record<StackedToastKind, string> = {
  success: "bg-[#E8F7EE] text-[#16A34A] dark:bg-[#1C3327] dark:text-[#34D399]",
  info: "bg-[#E8F1FD] text-[#2563EB] dark:bg-[#1D2A3A] dark:text-[#60A5FA]",
  warning: "bg-[#FEF3DC] text-[#D97706] dark:bg-[#332A19] dark:text-[#FBBF24]",
  neutral: "bg-[#EFEFEF] text-[#333333] dark:bg-[#313131] dark:text-[#E5E5E5]",
};

const BADGE_ICONS: Record<StackedToastTemplate["icon"], [LucideIcon, string, number]> = {
  check: [Check, "h-[12.5px] w-[12.5px]", 2.5],
  link: [Link2, "h-[12.5px] w-[12.5px]", 2.1],
  shield: [ShieldCheck, "h-[13px] w-[13px]", 2.1],
  download: [Download, "h-[12.5px] w-[12.5px]", 2.2],
  alert: [AlertCircle, "h-[13px] w-[13px]", 2.1],
};

const CARD_H = 46;
const EXPAND_STEP = CARD_H + 7;
const STACK_BASE_Y = 82;
const STACK_PEEK = 9;
const MAX_VISIBLE = 3;
const DISMISS_DRAG_PX = 72;
const FLICK_VEL_X = 480;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);
const isReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function stepSpring(pos: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - pos) * k - vel * c) * dt;
  return [pos + nextVel * dt, nextVel];
}

function getSlotTargets(depth: number, expanded: boolean) {
  if (depth >= MAX_VISIBLE) {
    return { y: expanded ? -14 : STACK_BASE_Y - STACK_PEEK * 2.6, scale: expanded ? 0.94 : 0.82, opacity: 0, tone: 0 };
  }
  if (expanded) {
    return { y: (MAX_VISIBLE - 1 - depth) * EXPAND_STEP, scale: 1, opacity: 1, tone: clamp(1 - depth * 0.16, 0.65, 1) };
  }
  return {
    y: STACK_BASE_Y - depth * STACK_PEEK,
    scale: 1 - depth * 0.06,
    opacity: depth === 0 ? 1 : depth === 1 ? 0.92 : 0.78,
    tone: depth === 0 ? 1 : depth === 1 ? 0.5 : 0.12,
  };
}

function makePhysics(t: ReturnType<typeof getSlotTargets>, init?: Partial<Pick<ToastPhysics, "y" | "scale" | "opacity">>): ToastPhysics {
  return {
    x: 0, xVel: 0, targetX: 0,
    y: init?.y ?? t.y, yVel: 0, targetY: t.y,
    scale: init?.scale ?? t.scale, scaleVel: 0, targetScale: t.scale,
    rotate: 0, rotateVel: 0, targetRotate: 0,
    opacity: init?.opacity ?? t.opacity, opacityVel: 0, targetOpacity: t.opacity,
    tone: t.tone, toneVel: 0, targetTone: t.tone,
    dragging: false, dismissing: false,
  };
}

function snapPhysics(p: ToastPhysics, skipDrag = false) {
  if (!skipDrag) { p.x = p.targetX; p.xVel = 0; p.rotate = p.targetRotate; p.rotateVel = 0; }
  p.y = p.targetY; p.yVel = 0;
  p.scale = p.targetScale; p.scaleVel = 0;
  p.opacity = p.targetOpacity; p.opacityVel = 0;
  p.tone = p.targetTone; p.toneVel = 0;
}

const createInitialToasts = (templates: readonly StackedToastTemplate[]): ToastItem[] =>
  [0, 1, 2].map((i) => ({ ...templates[i % templates.length], uid: 3 - i }));

const createInitialPhysicsMap = (list: ToastItem[]) =>
  new Map(list.map((item, depth) => [item.uid, makePhysics(getSlotTargets(depth, false))]));

function ToastBadge({ icon, kind }: { icon: StackedToastTemplate["icon"]; kind: StackedToastKind }) {
  const [Icon, sizeClass, strokeWidth] = BADGE_ICONS[icon];
  return (
    <span aria-hidden="true" className={`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full ${BADGE_TONES[kind]}`}>
      <Icon className={sizeClass} strokeWidth={strokeWidth} />
    </span>
  );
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
  const propsRef = useRef({ templates: safeTemplates, onDismiss, onPush, disabled });
  const prevDisabledRef = useRef(disabled);
  const engineRef = useRef({
    physics: createInitialPhysicsMap(createInitialToasts(safeTemplates)),
    toasts,
    expanded,
    nextUid: 4,
    cursor: 3,
    raf: 0,
    lastTime: 0,
    drag: {
      active: false, uid: -1, pointerId: -1,
      startX: 0, startY: 0, lastX: 0, lastTs: 0, velX: 0,
      lockedAxis: "" as "" | "x" | "y", moved: false,
    },
  });

  useEffect(() => {
    propsRef.current = { templates: safeTemplates, onDismiss, onPush, disabled };
  }, [safeTemplates, onDismiss, onPush, disabled]);

  useEffect(() => { engineRef.current.toasts = toasts; }, [toasts]);
  useEffect(() => { engineRef.current.expanded = expanded; }, [expanded]);

  const syncTargets = useCallback((list: ToastItem[], isExpanded: boolean) => {
    let activeDepth = 0;
    for (const item of list) {
      const p = engineRef.current.physics.get(item.uid);
      if (!p || p.dismissing) continue;
      const t = getSlotTargets(activeDepth++, isExpanded);
      p.targetY = t.y; p.targetScale = t.scale; p.targetOpacity = t.opacity; p.targetTone = t.tone;
      if (!p.dragging) { p.targetX = 0; p.targetRotate = 0; }
    }
  }, []);

  const paintAll = useCallback(() => {
    const { toasts: list, physics } = engineRef.current;
    for (let i = 0; i < list.length; i++) {
      const uid = list[i].uid;
      const el = cardRefs.current.get(uid);
      const p = physics.get(uid);
      if (!el || !p) continue;

      const dragFade = p.dragging ? clamp(1 - Math.abs(p.x) / 210, 0.2, 1) : 1;
      el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${p.scale.toFixed(4)}) rotate(${p.rotate.toFixed(2)}deg)`;
      el.style.opacity = clamp(p.opacity * dragFade, 0, 1).toFixed(3);
      el.style.backgroundColor = `color-mix(in srgb, var(--toast-front) ${(clamp(p.tone, 0, 1) * 100).toFixed(1)}%, var(--toast-back))`;
      el.style.zIndex = p.dragging ? "40" : String(Math.max(1, 30 - i));
    }
  }, []);

  const kickLoop = useCallback(() => {
    const eng = engineRef.current;
    if (eng.raf !== 0) return;
    eng.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, eng.lastTime);
      eng.lastTime = now;
      const reduced = isReducedMotion();
      let anyMoving = false;
      const toPrune: number[] = [];

      for (const item of eng.toasts) {
        const p = eng.physics.get(item.uid);
        if (!p) continue;
        if (reduced) {
          snapPhysics(p, p.dragging);
          if (p.dismissing || p.targetOpacity === 0) toPrune.push(item.uid);
          continue;
        }
        if (!p.dragging) {
          [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, p.dismissing ? 240 : 380, p.dismissing ? 26 : 28, dt);
          [p.rotate, p.rotateVel] = stepSpring(p.rotate, p.rotateVel, p.targetRotate, 340, 26, dt);
        }
        [p.y, p.yVel] = stepSpring(p.y, p.yVel, p.targetY, 360, 28, dt);
        [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.targetScale, 380, 28, dt);
        [p.opacity, p.opacityVel] = stepSpring(p.opacity, p.opacityVel, p.targetOpacity, 300, 26, dt);
        [p.tone, p.toneVel] = stepSpring(p.tone, p.toneVel, p.targetTone, 320, 27, dt);

        const settled =
          !p.dragging &&
          Math.abs(p.x - p.targetX) < 0.2 && Math.abs(p.xVel) < 1 &&
          Math.abs(p.y - p.targetY) < 0.15 && Math.abs(p.yVel) < 0.8 &&
          Math.abs(p.scale - p.targetScale) < 0.001 && Math.abs(p.scaleVel) < 0.006 &&
          Math.abs(p.rotate - p.targetRotate) < 0.02 && Math.abs(p.rotateVel) < 0.1 &&
          Math.abs(p.opacity - p.targetOpacity) < 0.01 && Math.abs(p.opacityVel) < 0.05 &&
          Math.abs(p.tone - p.targetTone) < 0.01;

        if (settled) {
          snapPhysics(p);
          if (p.dismissing || p.targetOpacity === 0) toPrune.push(item.uid);
        } else {
          anyMoving = true;
        }
      }

      paintAll();

      if (toPrune.length > 0) {
        const pruneSet = new Set(toPrune);
        const remaining = eng.toasts.filter((t) => !pruneSet.has(t.uid));
        for (const uid of toPrune) { eng.physics.delete(uid); cardRefs.current.delete(uid); }
        eng.toasts = remaining;
        setToasts(remaining);
      }

      eng.raf = anyMoving ? window.requestAnimationFrame(tick) : 0;
    };

    eng.raf = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [toasts, paintAll]);

  useEffect(() => {
    const eng = engineRef.current;
    return () => {
      if (eng.raf !== 0) { window.cancelAnimationFrame(eng.raf); eng.raf = 0; }
    };
  }, []);

  const setDeckExpanded = useCallback((next: boolean) => {
    const eng = engineRef.current;
    if (eng.expanded === next) return;
    eng.expanded = next;
    setExpanded(next);
    syncTargets(eng.toasts, next);
    kickLoop();
  }, [kickLoop, syncTargets]);

  const pushToast = useCallback((announce = true) => {
    const eng = engineRef.current;
    const pool = propsRef.current.templates;
    const tpl = pool[eng.cursor++ % pool.length];
    const uid = eng.nextUid++;
    const reduced = isReducedMotion();
    const target = getSlotTargets(0, eng.expanded);

    eng.physics.set(
      uid,
      makePhysics(target, reduced ? undefined : { y: target.y + 28, scale: 0.92, opacity: 0 })
    );
    const nextList: ToastItem[] = [{ ...tpl, uid }, ...eng.toasts];
    eng.toasts = nextList;
    setToasts(nextList);
    syncTargets(nextList, eng.expanded);
    if (announce) setLiveStatus(`Notification: ${tpl.title}`);
    propsRef.current.onPush?.(tpl);
    kickLoop();
  }, [kickLoop, syncTargets]);

  const dismissToast = useCallback((uid: number, direction: 1 | -1 = 1, initialVelX = 0, announce = true) => {
    const eng = engineRef.current;
    const p = eng.physics.get(uid);
    if (!p || p.dismissing) return;

    const item = eng.toasts.find((t) => t.uid === uid);
    p.dismissing = true; p.dragging = false;
    p.targetX = direction * 290;
    p.xVel = initialVelX !== 0 ? initialVelX : direction * 380;
    p.targetRotate = direction * 6;
    p.targetOpacity = 0;

    const updated = eng.toasts.map((t) => (t.uid === uid ? { ...t, dismissing: true } : t));
    eng.toasts = updated;
    setToasts(updated);

    if (eng.expanded && updated.every((t) => t.dismissing)) {
      eng.expanded = false;
      setExpanded(false);
    }
    syncTargets(updated, eng.expanded);
    if (item) {
      if (announce) setLiveStatus(`Dismissed ${item.title}`);
      propsRef.current.onDismiss?.(item);
    }
    kickLoop();
  }, [kickLoop, syncTargets]);

  const resetDeck = useCallback(() => {
    const eng = engineRef.current;
    eng.drag.active = false; eng.drag.uid = -1;
    setLiveStatus("");
    const fresh = createInitialToasts(propsRef.current.templates);
    eng.physics = createInitialPhysicsMap(fresh);
    eng.toasts = fresh;
    eng.expanded = false;
    setExpanded(false);
    setToasts(fresh);
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) resetDeck();
  }, [disabled, resetDeck]);

  useImperativeHandle(ref, () => ({
    expand: () => setDeckExpanded(true),
    collapse: () => setDeckExpanded(false),
    dismissFront: (announce = false) => {
      const front = engineRef.current.toasts.find((t) => !t.dismissing);
      if (front) dismissToast(front.uid, 1, 420, announce);
    },
    push: (announce = false) => pushToast(announce),
    reset: resetDeck,
  }), [dismissToast, pushToast, resetDeck, setDeckExpanded]);

  const handleCardPointerDown = useCallback((uid: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (propsRef.current.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = engineRef.current.physics.get(uid);
    if (!p || p.dismissing) return;
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    engineRef.current.drag = {
      active: true, uid, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, lastX: e.clientX,
      lastTs: performance.now(), velX: 0, lockedAxis: "", moved: false,
    };
  }, []);

  const handleCardPointerMove = useCallback((uid: number, e: React.PointerEvent<HTMLDivElement>) => {
    const eng = engineRef.current;
    const d = eng.drag;
    if (!d.active || d.uid !== uid || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.lockedAxis) {
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
      d.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    }
    if (d.lockedAxis !== "x") return;

    const p = eng.physics.get(uid);
    if (!p || p.dismissing) return;
    d.moved = true; p.dragging = true;

    const now = performance.now();
    d.velX = d.velX * 0.45 + (((e.clientX - d.lastX) / Math.max(4, now - d.lastTs)) * 1000) * 0.55;
    d.lastX = e.clientX; d.lastTs = now;
    p.x = dx; p.xVel = 0;
    p.rotate = clamp(dx * 0.042, -6.5, 6.5); p.rotateVel = 0;
    paintAll();
  }, [paintAll]);

  const endCardDrag = useCallback((uid: number, e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const eng = engineRef.current;
    const d = eng.drag;
    if (!d.active || d.uid !== uid || d.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    d.active = false; d.uid = -1; d.pointerId = -1;

    const p = eng.physics.get(uid);
    if (!p || p.dismissing) return;
    p.dragging = false;

    if (!d.moved) { if (!eng.expanded) setDeckExpanded(true); return; }
    if (!cancelled) {
      const fastFlick = Math.abs(d.velX) >= FLICK_VEL_X && Math.abs(p.x) >= 24;
      if (Math.abs(p.x) >= DISMISS_DRAG_PX || fastFlick) {
        const dir: 1 | -1 = (fastFlick ? d.velX : p.x) >= 0 ? 1 : -1;
        dismissToast(uid, dir, clamp(d.velX, -950, 950), true);
        return;
      }
    }
    p.targetX = 0; p.targetRotate = 0;
    kickLoop();
  }, [dismissToast, kickLoop, setDeckExpanded]);

  const activeCount = toasts.filter((t) => !t.dismissing).length;

  return (
    <div className={`relative flex w-[264px] max-w-full flex-col items-center select-none [--toast-back:#EBEBEB] [--toast-front:#FFFFFF] dark:[--toast-back:#181818] dark:[--toast-front:#262626] ${className}`}>
      <div
        role="region"
        aria-label="Notifications deck. Hover or click to expand, drag any card horizontally to dismiss."
        onPointerEnter={(e) => { if (!disabled && e.pointerType === "mouse" && activeCount > 1) setDeckExpanded(true); }}
        onPointerLeave={(e) => { if (!disabled && e.pointerType === "mouse" && !engineRef.current.drag.active) setDeckExpanded(false); }}
        className="relative h-[152px] w-full"
      >
        {activeCount === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[12px] font-medium tracking-[-0.01em] text-[#737373] dark:text-[#808080]">All caught up</span>
          </div>
        ) : null}

        {toasts.map((item, idx) => {
          const isTopInteractive = expanded || idx === 0;
          return (
            <div
              key={item.uid}
              ref={(el) => { if (el) cardRefs.current.set(item.uid, el); else cardRefs.current.delete(item.uid); }}
              tabIndex={!disabled && isTopInteractive ? 0 : -1}
              aria-hidden={!isTopInteractive || undefined}
              onPointerDown={(e) => handleCardPointerDown(item.uid, e)}
              onPointerMove={(e) => handleCardPointerMove(item.uid, e)}
              onPointerUp={(e) => endCardDrag(item.uid, e, false)}
              onPointerCancel={(e) => endCardDrag(item.uid, e, true)}
              onFocus={() => { if (!disabled && activeCount > 1) setDeckExpanded(true); }}
              onKeyDown={(e) => {
                if (disabled) return;
                if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); dismissToast(item.uid, 1, 360, true); }
                else if (e.key === "Escape" && expanded) { e.preventDefault(); setDeckExpanded(false); }
              }}
              className={`group absolute top-0 right-0 left-0 flex h-[46px] origin-bottom items-center gap-[10px] rounded-[13px] bg-[#FFFFFF] px-[11px] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:bg-[#252525] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${
                !disabled && isTopInteractive ? "cursor-grab touch-pan-y active:cursor-grabbing" : "pointer-events-none"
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
                onClick={(e) => { e.stopPropagation(); if (!disabled) dismissToast(item.uid, 1, 380, true); }}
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
          onClick={(e) => { e.stopPropagation(); if (!disabled) pushToast(true); }}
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

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
