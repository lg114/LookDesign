"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface PeelBackCornerCardHandle {
  /** Smoothly peel open or fold back the top cardstock. */
  setPeeled: (peeled: boolean) => void;
  /** Drive the corner tip to card-local coordinates `(x, y)` for interactive/demo previews. */
  peekTo: (x: number, y: number) => void;
  /** Return immediately to the resting curled-corner state. */
  reset: () => void;
}

export interface PeelBackCornerCardProps {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  serial?: string;
  revealLabel?: string;
  inviteCode?: string;
  validityLabel?: string;
  defaultPeeled?: boolean;
  onPeeledChange?: (peeled: boolean) => void;
  onCopyCode?: (code: string) => void;
  disabled?: boolean;
  ref?: React.Ref<PeelBackCornerCardHandle>;
  className?: string;
}

type Pt = [number, number];

const CARD_W = 228;
const CARD_H = 140;
const CARD_R = 16;
const REST_X = CARD_W - 30;
const REST_Y = CARD_H - 28;
const OPEN_X = -CARD_W * 1.06;
const OPEN_Y = -CARD_H * 1.06;
const COMMIT_AREA = 0.42;
const FLICK_SPEED = 520;
const OUTER_BOX: Pt[] = [
  [-2, -2],
  [CARD_W + 2, -2],
  [CARD_W + 2, CARD_H + 2],
  [-2, CARD_H + 2],
];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function buildRoundedRect(w: number, h: number, r: number, segs = 8): Pt[] {
  const pts: Pt[] = [];
  const corners: Array<[number, number, number, number]> = [
    [w - r, r, -Math.PI / 2, 0],
    [w - r, h - r, 0, Math.PI / 2],
    [r, h - r, Math.PI / 2, Math.PI],
    [r, r, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = a0 + ((a1 - a0) * i) / segs;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

function clipHalfPlane(poly: Pt[], mx: number, my: number, nx: number, ny: number, sign: 1 | -1): Pt[] {
  const out: Pt[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = sign * ((a[0] - mx) * nx + (a[1] - my) * ny);
    const db = sign * ((b[0] - mx) * nx + (b[1] - my) * ny);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function polyArea(poly: Pt[]): number {
  let s = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) * 0.5;
}

function toSvgPath(poly: Pt[]): string {
  if (poly.length < 3) return "";
  let d = `M${poly[0][0].toFixed(2)} ${poly[0][1].toFixed(2)}`;
  for (let i = 1; i < poly.length; i++) d += `L${poly[i][0].toFixed(2)} ${poly[i][1].toFixed(2)}`;
  return `${d}Z`;
}

function toCssPolygon(poly: Pt[]): string {
  return `polygon(${poly.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(", ")})`;
}

const CARD_POLY = buildRoundedRect(CARD_W, CARD_H, CARD_R, 8);
const CARD_AREA = polyArea(CARD_POLY);

function constrainCorner(tx: number, ty: number): Pt {
  const ix = CARD_W - tx;
  const iy = CARD_H - ty;
  if (ix <= 4 && iy <= 4) return [CARD_W - 6, CARD_H - 6];
  const maxX = CARD_W + clamp(iy * 0.16, 0, 18);
  const maxY = CARD_H + clamp(ix * 0.16, 0, 18);
  return [clamp(tx, -CARD_W * 0.92, maxX), clamp(ty, -CARD_H * 0.92, maxY)];
}

async function copyPlain(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted contexts
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function PeelBackCornerCard({
  eyebrow = "Studio Pass",
  title = "Private Preview",
  subtitle = "Autumn · Zurich",
  serial = "042",
  revealLabel = "Invite Key",
  inviteCode = "LD-042-K9",
  validityLabel = "Valid 24h",
  defaultPeeled = false,
  onPeeledChange,
  onCopyCode,
  disabled = false,
  ref,
  className = "",
}: PeelBackCornerCardProps) {
  const uid = useId().replace(/:/g, "");
  const clipId = `pbcc-clip-${uid}`;
  const flapGradId = `pbcc-flap-${uid}`;
  const cavGradId = `pbcc-cav-${uid}`;
  const shGradId = `pbcc-sh-${uid}`;

  const [peeled, setPeeledState] = useState(defaultPeeled);
  const [copied, setCopied] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef({
    host: null as HTMLDivElement | null,
    stage: null as HTMLDivElement | null,
    front: null as HTMLDivElement | null,
    cavShadow: null as SVGPathElement | null,
    flapShFar: null as SVGPathElement | null,
    flapShWide: null as SVGPathElement | null,
    flapShTight: null as SVGPathElement | null,
    flapBody: null as SVGPathElement | null,
    creaseLine: null as SVGLineElement | null,
    flapGrad: null as SVGLinearGradientElement | null,
    cavGrad: null as SVGLinearGradientElement | null,
    shGrad: null as SVGLinearGradientElement | null,
  });

  const rt = useRef({
    peeled: defaultPeeled,
    reduced: false,
    scale: 1,
    x: defaultPeeled ? OPEN_X : REST_X,
    y: defaultPeeled ? OPEN_Y : REST_Y,
    vx: 0,
    vy: 0,
    tx: defaultPeeled ? OPEN_X : REST_X,
    ty: defaultPeeled ? OPEN_Y : REST_Y,
    k: 320,
    zeta: 0.66,
    peelRatio: defaultPeeled ? 1 : 0.015,
    dragging: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    offsetX: 0,
    offsetY: 0,
    moved: false,
    lastTs: 0,
    rafId: 0,
    lastFrameTs: 0,
    copyTimer: null as number | null,
    onPeeledChange,
    onCopyCode,
    wake: () => {},
  });

  useEffect(() => {
    rt.current.onPeeledChange = onPeeledChange;
    rt.current.onCopyCode = onCopyCode;
  }, [onPeeledChange, onCopyCode]);

  useEffect(() => {
    rt.current.scale = stageScale;
  }, [stageScale]);

  useEffect(() => {
    if (disabled) setLiveStatus("");
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = dom.current.host;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w <= 0) return;
      const next = Math.round(clamp(w / (CARD_W + 24), 0.72, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintFold = useCallback(() => {
    const r = rt.current;
    const d = dom.current;
    const {
      front,
      cavShadow,
      flapShFar,
      flapShWide,
      flapShTight,
      flapBody,
      creaseLine,
      flapGrad,
      cavGrad,
      shGrad,
    } = d;
    if (!front) return;

    const dx = CARD_W - r.x;
    const dy = CARD_H - r.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.75) {
      r.peelRatio = 0;
      front.style.clipPath = "none";
      front.style.visibility = "visible";
      front.style.opacity = "1";
      if (cavShadow) cavShadow.setAttribute("d", "");
      if (flapShFar) flapShFar.setAttribute("d", "");
      if (flapShWide) flapShWide.setAttribute("d", "");
      if (flapShTight) flapShTight.setAttribute("d", "");
      if (flapBody) flapBody.setAttribute("d", "");
      if (creaseLine) creaseLine.setAttribute("opacity", "0");
      return;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    const mx = (r.x + CARD_W) * 0.5;
    const my = (r.y + CARD_H) * 0.5;
    const halfDist = dist * 0.5;

    const exposed = clipHalfPlane(CARD_POLY, mx, my, nx, ny, 1);
    const kept = clipHalfPlane(OUTER_BOX, mx, my, nx, ny, -1);
    const ratio = exposed.length >= 3 ? polyArea(exposed) / CARD_AREA : 0;
    r.peelRatio = ratio;

    // Fade the retreating flap cleanly only once the sheet is sweeping past the top-left corner
    const retreatFade = r.peeled ? clamp((0.995 - ratio) / 0.14, 0, 1) : 1;

    if (kept.length < 3 || (r.peeled && ratio >= 0.995)) {
      front.style.clipPath = "polygon(0px 0px, 0px 0px, 0px 0px)";
      front.style.visibility = "hidden";
    } else {
      front.style.clipPath = toCssPolygon(kept);
      front.style.visibility = "visible";
    }

    if (exposed.length < 3 || retreatFade <= 0.004) {
      if (cavShadow) cavShadow.setAttribute("d", "");
      if (flapShFar) flapShFar.setAttribute("d", "");
      if (flapShWide) flapShWide.setAttribute("d", "");
      if (flapShTight) flapShTight.setAttribute("d", "");
      if (flapBody) flapBody.setAttribute("d", "");
      if (creaseLine) creaseLine.setAttribute("opacity", "0");
      return;
    }

    // Reflect every exposed vertex across the perpendicular bisector -> exact 2D folded paper back
    const flap: Pt[] = new Array(exposed.length);
    const shTight: Pt[] = new Array(exposed.length);
    const shWide: Pt[] = new Array(exposed.length);
    const shFar: Pt[] = new Array(exposed.length);

    const liftFactor = clamp(halfDist / 32, 0.48, 1.55);
    const liftScale = liftFactor / Math.max(halfDist, 1);
    const ox1 = -nx * 5.2;
    const oy1 = -ny * 5.2 + 0.9;
    const ox2 = -nx * 11.5;
    const oy2 = -ny * 11.5 + 1.8;
    const ox3 = -nx * 19.5;
    const oy3 = -ny * 19.5 + 2.8;

    // Extract crease endpoints along tangent (-ny, nx)
    let minT = Infinity;
    let maxT = -Infinity;
    let ca: Pt | null = null;
    let cb: Pt | null = null;

    for (let i = 0; i < exposed.length; i++) {
      const [ex, ey] = exposed[i];
      const perp = (ex - mx) * nx + (ey - my) * ny;
      const fx = ex - 2 * perp * nx;
      const fy = ey - 2 * perp * ny;
      flap[i] = [fx, fy];

      const lift = perp * liftScale;
      shTight[i] = [fx + lift * ox1, fy + lift * oy1];
      shWide[i] = [fx + lift * ox2, fy + lift * oy2];
      shFar[i] = [fx + lift * ox3, fy + lift * oy3];

      if (perp < 0.08) {
        const proj = (ex - mx) * -ny + (ey - my) * nx;
        if (proj < minT) {
          minT = proj;
          ca = [ex, ey];
        }
        if (proj > maxT) {
          maxT = proj;
          cb = [ex, ey];
        }
      }
    }

    const opStr = retreatFade.toFixed(3);
    const cavDepth = clamp(halfDist * 0.65, 12, 36);
    const shSpan = halfDist + 20 * liftFactor;

    if (flapGrad) {
      flapGrad.setAttribute("x1", mx.toFixed(2));
      flapGrad.setAttribute("y1", my.toFixed(2));
      flapGrad.setAttribute("x2", (mx - nx * halfDist).toFixed(2));
      flapGrad.setAttribute("y2", (my - ny * halfDist).toFixed(2));
    }
    if (cavGrad) {
      cavGrad.setAttribute("x1", mx.toFixed(2));
      cavGrad.setAttribute("y1", my.toFixed(2));
      cavGrad.setAttribute("x2", (mx + nx * cavDepth).toFixed(2));
      cavGrad.setAttribute("y2", (my + ny * cavDepth).toFixed(2));
    }
    if (shGrad) {
      shGrad.setAttribute("x1", mx.toFixed(2));
      shGrad.setAttribute("y1", my.toFixed(2));
      shGrad.setAttribute("x2", (mx - nx * shSpan).toFixed(2));
      shGrad.setAttribute("y2", (my - ny * shSpan).toFixed(2));
    }
    if (cavShadow) {
      cavShadow.setAttribute("d", toSvgPath(exposed));
      cavShadow.setAttribute("opacity", (retreatFade * clamp(halfDist / 16, 0, 1)).toFixed(3));
    }
    if (flapShFar) {
      flapShFar.setAttribute("d", toSvgPath(shFar));
      flapShFar.setAttribute("opacity", (retreatFade * 0.32).toFixed(3));
    }
    if (flapShWide) {
      flapShWide.setAttribute("d", toSvgPath(shWide));
      flapShWide.setAttribute("opacity", (retreatFade * 0.52).toFixed(3));
    }
    if (flapShTight) {
      flapShTight.setAttribute("d", toSvgPath(shTight));
      flapShTight.setAttribute("opacity", opStr);
    }
    if (flapBody) {
      flapBody.setAttribute("d", toSvgPath(flap));
      flapBody.setAttribute("opacity", opStr);
    }
    if (creaseLine) {
      if (ca && cb && Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) > 1) {
        creaseLine.setAttribute("x1", ca[0].toFixed(2));
        creaseLine.setAttribute("y1", ca[1].toFixed(2));
        creaseLine.setAttribute("x2", cb[0].toFixed(2));
        creaseLine.setAttribute("y2", cb[1].toFixed(2));
        creaseLine.setAttribute("opacity", (retreatFade * clamp(halfDist / 14, 0, 1)).toFixed(3));
      } else {
        creaseLine.setAttribute("opacity", "0");
      }
    }
  }, []);

  const stepLoop = useCallback(() => {
    const tick = (now: number) => {
      const r = rt.current;
      const dt = r.lastFrameTs ? Math.min((now - r.lastFrameTs) / 1000, 0.032) : 1 / 60;
      r.lastFrameTs = now;

      if (r.dragging) {
        r.rafId = 0;
        r.lastFrameTs = 0;
        return;
      }

      const c = 2 * Math.sqrt(r.k) * r.zeta;
      const ax = r.k * (r.tx - r.x) - c * r.vx;
      const ay = r.k * (r.ty - r.y) - c * r.vy;
      r.vx += ax * dt;
      r.vy += ay * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;

      // Prevent overshoot past flat bottom-right when snapping back like stiff cardstock
      if (!r.peeled && r.x > CARD_W - 4 && r.y > CARD_H - 4) {
        r.x = Math.min(r.x, CARD_W - 4);
        r.y = Math.min(r.y, CARD_H - 4);
        if (r.vx > 0) r.vx *= -0.18;
        if (r.vy > 0) r.vy *= -0.18;
      }

      paintFold();

      const settled =
        Math.abs(r.tx - r.x) < 0.08 &&
        Math.abs(r.ty - r.y) < 0.08 &&
        Math.abs(r.vx) < 0.4 &&
        Math.abs(r.vy) < 0.4;

      if (settled) {
        r.x = r.tx;
        r.y = r.ty;
        r.vx = 0;
        r.vy = 0;
        paintFold();
        r.rafId = 0;
        r.lastFrameTs = 0;
        return;
      }

      r.rafId = requestAnimationFrame(tick);
    };

    const r = rt.current;
    if (!r.rafId) {
      r.lastFrameTs = 0;
      r.rafId = requestAnimationFrame(tick);
    }
  }, [paintFold]);

  useEffect(() => {
    rt.current.wake = stepLoop;
  }, [stepLoop]);

  useLayoutEffect(() => {
    paintFold();
  }, [paintFold]);

  useEffect(() => {
    const r = rt.current;
    return () => {
      if (r.rafId) cancelAnimationFrame(r.rafId);
      if (r.copyTimer !== null) window.clearTimeout(r.copyTimer);
    };
  }, []);

  const commitPeeled = useCallback(
    (next: boolean, opts?: { instant?: boolean; announce?: boolean; tx?: number; ty?: number }) => {
      const r = rt.current;
      const changed = r.peeled !== next;
      r.peeled = next;
      r.dragging = false;
      r.pointerId = -1;
      setPeeledState(next);

      if (changed) r.onPeeledChange?.(next);
      if (opts?.announce !== false && !disabled) {
        setLiveStatus(next ? `${revealLabel} ${inviteCode} revealed` : "Pass folded");
      }

      const goalX = opts?.tx ?? (next ? OPEN_X : REST_X);
      const goalY = opts?.ty ?? (next ? OPEN_Y : REST_Y);
      r.tx = goalX;
      r.ty = goalY;

      if (r.reduced || opts?.instant) {
        if (r.rafId) {
          cancelAnimationFrame(r.rafId);
          r.rafId = 0;
        }
        r.x = goalX;
        r.y = goalY;
        r.vx = 0;
        r.vy = 0;
        paintFold();
        return;
      }

      if (next) {
        r.k = 205;
        r.zeta = 0.86;
      } else {
        // When folding back from fully open, bring the corner back into the top-left entrance edge
        if (r.x < -CARD_W * 0.9 && r.y < -CARD_H * 0.9) {
          r.x = -CARD_W * 0.78;
          r.y = -CARD_H * 0.78;
        }
        r.k = 245;
        r.zeta = 0.72;
      }
      r.wake();
    },
    [disabled, inviteCode, paintFold, revealLabel]
  );

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) {
      commitPeeled(rt.current.peeled, { instant: true, announce: false });
    }
  }, [reducedMotion, commitPeeled]);

  useImperativeHandle(
    ref,
    () => ({
      setPeeled: (next: boolean) => commitPeeled(next, { announce: false }),
      peekTo: (x: number, y: number) => {
        const r = rt.current;
        if (r.dragging) return;
        const [cx, cy] = constrainCorner(x, y);
        if (r.peeled) {
          r.peeled = false;
          setPeeledState(false);
        }
        r.tx = cx;
        r.ty = cy;
        r.k = 190;
        r.zeta = 0.84;
        if (r.reduced) {
          r.x = cx;
          r.y = cy;
          r.vx = 0;
          r.vy = 0;
          paintFold();
        } else {
          r.wake();
        }
      },
      reset: () => {
        const r = rt.current;
        setCopied(false);
        if (r.copyTimer !== null) {
          window.clearTimeout(r.copyTimer);
          r.copyTimer = null;
        }
        commitPeeled(false, { announce: false });
      },
    }),
    [commitPeeled, paintFold]
  );

  const clientToLocal = useCallback((clientX: number, clientY: number): Pt | null => {
    const stage = dom.current.stage;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = CARD_W / rect.width;
    const sy = CARD_H / rect.height;
    return [(clientX - rect.left) * sx, (clientY - rect.top) * sy];
  }, []);

  const handleFrontPointerMoveHover = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const r = rt.current;
      if (disabled || r.peeled || r.dragging || r.reduced || e.pointerType !== "mouse") return;
      const local = clientToLocal(e.clientX, e.clientY);
      if (!local) return;
      const distCorner = Math.hypot(CARD_W - local[0], CARD_H - local[1]);
      const prox = clamp(1 - distCorner / 118, 0, 1);
      const lift = prox * prox;
      // Gently invite the corner up toward the pointer as it nears the curled tip
      const biasX = clamp((CARD_W - local[0]) * 0.14, 0, 14) * lift;
      const biasY = clamp((CARD_H - local[1]) * 0.14, 0, 12) * lift;
      r.tx = REST_X - 16 * lift - biasX;
      r.ty = REST_Y - 14 * lift - biasY;
      r.k = 230;
      r.zeta = 0.82;
      r.wake();
    },
    [clientToLocal, disabled]
  );

  const handleFrontPointerLeave = useCallback(() => {
    const r = rt.current;
    if (disabled || r.peeled || r.dragging || r.reduced) return;
    r.tx = REST_X;
    r.ty = REST_Y;
    r.k = 260;
    r.zeta = 0.72;
    r.wake();
  }, [disabled]);

  const handleFrontPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || rt.current.peeled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const local = clientToLocal(e.clientX, e.clientY);
      if (!local) return;

      const r = rt.current;
      if (r.rafId) {
        cancelAnimationFrame(r.rafId);
        r.rafId = 0;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      r.dragging = true;
      r.pointerId = e.pointerId;
      r.startClientX = e.clientX;
      r.startClientY = e.clientY;
      r.moved = false;
      r.vx = 0;
      r.vy = 0;
      r.lastTs = performance.now();

      // Keep exact 1:1 grab offset so dragging never jumps on the first frame
      r.offsetX = r.x - local[0];
      r.offsetY = r.y - local[1];
    },
    [clientToLocal, disabled]
  );

  const handleFrontPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const r = rt.current;
      if (!r.dragging || r.pointerId !== e.pointerId) {
        handleFrontPointerMoveHover(e);
        return;
      }
      const local = clientToLocal(e.clientX, e.clientY);
      if (!local) return;

      if (!r.moved && Math.hypot(e.clientX - r.startClientX, e.clientY - r.startClientY) >= 5) {
        r.moved = true;
      }
      if (!r.moved) return;

      const now = performance.now();
      const dt = Math.max((now - r.lastTs) / 1000, 0.004);
      r.lastTs = now;

      // Gently bleed off large mid-card grab offsets as you pull inward so you can always reach full peel
      const offLen = Math.hypot(r.offsetX, r.offsetY);
      if (offLen > 16) {
        const decay = Math.pow(0.08, dt);
        r.offsetX *= decay;
        r.offsetY *= decay;
      }

      const [nx, ny] = constrainCorner(local[0] + r.offsetX, local[1] + r.offsetY);
      const instVx = (nx - r.x) / dt;
      const instVy = (ny - r.y) / dt;
      r.vx = r.vx * 0.55 + clamp(instVx, -2400, 2400) * 0.45;
      r.vy = r.vy * 0.55 + clamp(instVy, -2400, 2400) * 0.45;
      r.x = nx;
      r.y = ny;
      paintFold();
    },
    [clientToLocal, handleFrontPointerMoveHover, paintFold]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const r = rt.current;
      if (!r.dragging || r.pointerId !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      r.dragging = false;
      r.pointerId = -1;

      if (!cancelled && !r.moved) {
        commitPeeled(true);
        return;
      }

      // Project velocity inward toward top-left diagonal
      const inwardSpeed = -(r.vx * 0.78 + r.vy * 0.62);
      const shouldCommit =
        !cancelled &&
        (r.peelRatio >= COMMIT_AREA || (inwardSpeed >= FLICK_SPEED && r.peelRatio >= 0.14));

      if (shouldCommit) {
        // Carry the user's peel angle into the final sweep off top-left
        const dirX = r.x - CARD_W;
        const dirY = r.y - CARD_H;
        const len = Math.max(Math.hypot(dirX, dirY), 1);
        const sweep = Math.hypot(CARD_W, CARD_H) * 1.48;
        const tx = Math.min(OPEN_X * 0.75, CARD_W + (dirX / len) * sweep);
        const ty = Math.min(OPEN_Y * 0.75, CARD_H + (dirY / len) * sweep);
        commitPeeled(true, { tx, ty });
      } else {
        // Stiff cardstock snap-back with crisp underdamped elasticity
        r.tx = REST_X;
        r.ty = REST_Y;
        r.k = 360;
        r.zeta = 0.62;
        if (r.reduced) {
          r.x = REST_X;
          r.y = REST_Y;
          r.vx = 0;
          r.vy = 0;
          paintFold();
        } else {
          r.wake();
        }
      }
    },
    [commitPeeled, paintFold]
  );

  const handleCopy = useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (disabled) return;
      const ok = await copyPlain(inviteCode);
      if (!ok) return;
      rt.current.onCopyCode?.(inviteCode);
      setCopied(true);
      setLiveStatus(`${inviteCode} copied`);
      if (rt.current.copyTimer !== null) window.clearTimeout(rt.current.copyTimer);
      rt.current.copyTimer = window.setTimeout(() => {
        rt.current.copyTimer = null;
        setCopied(false);
      }, 1500);
    },
    [disabled, inviteCode]
  );

  const handleFoldBack = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (disabled || !rt.current.peeled) return;
      commitPeeled(false);
    },
    [commitPeeled, disabled]
  );

  return (
    <div
      ref={(el) => {
        dom.current.host = el;
      }}
      className={`relative flex w-full items-center justify-center select-none [--cav-sh:rgba(0,0,0,0.17)] [--crease-hi:rgba(255,255,255,0.86)] [--flap-0:#dadad6] [--flap-1:#fcfcfb] [--flap-2:#f0f0ed] [--flap-3:#e6e6e3] [--flap-sh:rgba(0,0,0,0.12)] [--flap-stroke:rgba(0,0,0,0.08)] dark:[--cav-sh:rgba(0,0,0,0.54)] dark:[--crease-hi:#4a4a4a] dark:[--flap-0:#202020] dark:[--flap-1:#404040] dark:[--flap-2:#333333] dark:[--flap-3:#2c2c2c] dark:[--flap-sh:rgba(0,0,0,0.42)] dark:[--flap-stroke:transparent] ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>

      <div
        ref={(el) => {
          dom.current.stage = el;
        }}
        data-peel-interactive=""
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Escape" && peeled) {
            e.preventDefault();
            commitPeeled(false);
          }
        }}
        style={{
          width: `${CARD_W}px`,
          height: `${CARD_H}px`,
          transform: stageScale === 1 ? undefined : `scale(${stageScale})`,
        }}
        className="relative shrink-0 origin-center"
      >
        {/* Layer 1: Hidden invite key base cavity (revealed underneath as cardstock peels) */}
        <div
          onClick={peeled ? handleFoldBack : undefined}
          className={`absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[16px] bg-[#ECECEC] px-[18px] py-[15px] ring-1 ring-black/[0.07] shadow-[0_3px_12px_-3px_rgba(0,0,0,0.08)] dark:bg-[#1E1E1E] dark:ring-0 dark:shadow-none ${
            peeled && !disabled ? "cursor-pointer" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]"
              />
              <span className="font-mono text-[10px] leading-none font-medium tracking-[0.11em] uppercase text-[#5E5E5E] dark:text-[#969696]">
                {revealLabel}
              </span>
            </div>

            <button
              type="button"
              tabIndex={peeled && !disabled ? 0 : -1}
              aria-hidden={!peeled}
              onClick={handleFoldBack}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[7px] px-1.5 text-[11px] font-medium text-[#666666] transition-colors duration-150 hover:bg-black/[0.06] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/40 dark:text-[#8E8E8E] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F5] dark:focus-visible:outline-white/45"
            >
              <svg
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                className="h-3 w-3 shrink-0"
              >
                <path
                  d="M2.5 5.5H7.25C8.49 5.5 9.5 6.51 9.5 7.75C9.5 8.99 8.49 10 7.25 10H5.5M2.5 5.5L4.75 3.25M2.5 5.5L4.75 7.75"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Fold</span>
            </button>
          </div>

          <div className="my-auto pt-0.5">
            <div className="font-mono text-[19px] leading-none font-semibold tracking-[0.06em] tabular-nums text-[#111111] dark:text-[#F5F5F5]">
              {inviteCode}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              tabIndex={peeled && !disabled ? 0 : -1}
              aria-hidden={!peeled}
              onClick={(e) => void handleCopy(e)}
              className={`inline-flex h-[26px] cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] leading-none font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/40 dark:focus-visible:outline-white/45 ${
                copied
                  ? "bg-[#16A34A]/14 text-[#15803D] dark:bg-[#4ADE80]/16 dark:text-[#4ADE80]"
                  : "bg-black/[0.06] text-[#171717] hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-[#F0F0F0] dark:hover:bg-white/[0.14]"
              }`}
            >
              {copied ? (
                <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="h-3 w-3 shrink-0">
                  <path
                    d="M2.5 6.2L4.9 8.6L9.5 3.6"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="h-3 w-3 shrink-0">
                  <rect
                    x="4.25"
                    y="4.25"
                    width="5.5"
                    height="5.5"
                    rx="1.25"
                    stroke="currentColor"
                    strokeWidth="1.25"
                  />
                  <path
                    d="M7.75 4.25V3.1C7.75 2.49 7.26 2 6.65 2H3.1C2.49 2 2 2.49 2 3.1V6.65C2 7.26 2.49 7.75 3.1 7.75H4.25"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <span>{copied ? "Copied" : "Copy key"}</span>
            </button>

            <span className="-mr-1.5 -mb-1 inline-flex items-center gap-1.5 font-mono text-[9.5px] leading-none tracking-[0.08em] uppercase text-[#737373] dark:text-[#787878]">
              <span>{validityLabel}</span>
              <span
                aria-hidden="true"
                className="h-[5px] w-[5px] rounded-full bg-[#16A34A] dark:bg-[#4ADE80]"
              />
            </span>
          </div>
        </div>

        {/* Layer 2: Peelable top pass cardstock, dynamically clipped along the live crease line */}
        <div
          ref={(el) => {
            dom.current.front = el;
          }}
          role="button"
          tabIndex={!peeled && !disabled ? 0 : -1}
          aria-expanded={peeled}
          aria-label={`${title} — drag corner or press Enter to peel open`}
          onPointerDown={handleFrontPointerDown}
          onPointerMove={handleFrontPointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onPointerLeave={handleFrontPointerLeave}
          onKeyDown={(e) => {
            if (disabled || peeled) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              commitPeeled(true);
            }
          }}
          className={`absolute inset-0 flex touch-none flex-col justify-between overflow-hidden rounded-[16px] bg-white px-[18px] py-[15px] ring-1 ring-inset ring-black/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 dark:bg-[#282828] dark:ring-0 dark:focus-visible:outline-white/45 ${
            peeled ? "pointer-events-none" : disabled ? "cursor-default" : "cursor-grab active:cursor-grabbing"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] leading-none font-medium tracking-[0.12em] uppercase text-[#707070] dark:text-[#8E8E8E]">
              {eyebrow}
            </span>
            <span className="font-mono text-[10.5px] leading-none tabular-nums text-[#8A8A8A] dark:text-[#787878]">
              {serial}
            </span>
          </div>

          <div className="pr-10">
            <div className="text-[16px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#111111] dark:text-[#F5F5F5]">
              {title}
            </div>
            <div className="mt-1 text-[11.5px] leading-[1.25] text-[#666666] dark:text-[#9A9A9A]">
              {subtitle}
            </div>
          </div>
        </div>

        {/* Layer 3: Real-time 2D paper-fold shadow, cylindrical backside shading, and crease highlight */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${CARD_W} ${CARD_H}`}
          width={CARD_W}
          height={CARD_H}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x="0" y="0" width={CARD_W} height={CARD_H} rx={CARD_R} ry={CARD_R} />
            </clipPath>

            <linearGradient
              id={cavGradId}
              ref={(el) => {
                dom.current.cavGrad = el;
              }}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--cav-sh)" />
              <stop offset="100%" stopColor="var(--cav-sh)" stopOpacity="0" />
            </linearGradient>

            <linearGradient
              id={shGradId}
              ref={(el) => {
                dom.current.shGrad = el;
              }}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--flap-sh)" />
              <stop offset="62%" stopColor="var(--flap-sh)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--flap-sh)" stopOpacity="0" />
            </linearGradient>

            <linearGradient
              id={flapGradId}
              ref={(el) => {
                dom.current.flapGrad = el;
              }}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="var(--flap-0)" />
              <stop offset="18%" stopColor="var(--flap-1)" />
              <stop offset="56%" stopColor="var(--flap-2)" />
              <stop offset="100%" stopColor="var(--flap-3)" />
            </linearGradient>
          </defs>

          {/* Shadows strictly clipped to the card silhouette (zero outer bleed in Dark Mode) */}
          <g clipPath={`url(#${clipId})`}>
            <path
              ref={(el) => {
                dom.current.cavShadow = el;
              }}
              fill={`url(#${cavGradId})`}
            />
            <path
              ref={(el) => {
                dom.current.flapShFar = el;
              }}
              fill={`url(#${shGradId})`}
            />
            <path
              ref={(el) => {
                dom.current.flapShWide = el;
              }}
              fill={`url(#${shGradId})`}
            />
            <path
              ref={(el) => {
                dom.current.flapShTight = el;
              }}
              fill={`url(#${shGradId})`}
            />
          </g>

          {/* Folded cardstock reverse side (allowed to extend smoothly past card edges while peeling) */}
          <path
            ref={(el) => {
              dom.current.flapBody = el;
            }}
            fill={`url(#${flapGradId})`}
            stroke="var(--flap-stroke)"
            strokeWidth="0.75"
            strokeLinejoin="round"
          />

          {/* Subtle specular crease ridge along the fold line */}
          <line
            ref={(el) => {
              dom.current.creaseLine = el;
            }}
            stroke="var(--crease-hi)"
            strokeWidth="0.85"
            strokeLinecap="round"
            opacity="0"
          />
        </svg>
      </div>
    </div>
  );
}
