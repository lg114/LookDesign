"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

export interface OpticalSpecLoupeProps {
  /** Primary display word inspected by the optical loupe. */
  word?: string;
  /** Quiet editorial sub-line positioned beneath the display word. */
  caption?: string;
  /** Disable pointer & keyboard interaction (preview-only mode). */
  disabled?: boolean;
  /** Optional container class name. */
  className?: string;
}

export interface OpticalSpecLoupeHandle {
  /** Programmatically glide the loupe to a normalized [0..1] coordinate, or null to dismiss. */
  setNormalizedLoupe: (point: { nx: number; ny: number; zoom?: number } | null) => void;
  /** Toggle between default (1.72x) and high (2.4x) magnification. */
  toggleZoom: () => void;
  /** Reset loupe to resting dismissed state. */
  reset: () => void;
}

interface GlyphBox {
  char: string;
  left: number;
  width: number;
  top: number;
  bottom: number;
  anatomy: "cap" | "asc" | "x-h" | "desc";
}

interface StageMetrics {
  width: number;
  height: number;
  wordLeft: number;
  wordRight: number;
  baselineY: number;
  capY: number;
  xHeightY: number;
  descenderY: number;
  subTop: number;
  subBottom: number;
  subBaselineY: number;
  fontSizePx: number;
  glyphs: GlyphBox[];
}

interface Spring1D {
  x: number;
  v: number;
  target: number;
}

const LENS_SIZE = 108;
const LENS_RADIUS = LENS_SIZE / 2;
const ZOOM_DEFAULT = 1.72;
const ZOOM_HIGH = 2.4;

const ASCENDERS = new Set(["b", "d", "f", "h", "k", "l", "t"]);
const DESCENDERS = new Set(["g", "j", "p", "q", "y"]);

function stepSpring(s: Spring1D, k: number, zeta: number, dt: number): boolean {
  const c = 2 * zeta * Math.sqrt(k);
  const a = -k * (s.x - s.target) - c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
  if (Math.abs(s.x - s.target) < 0.001 && Math.abs(s.v) < 0.001) {
    s.x = s.target;
    s.v = 0;
    return false;
  }
  return true;
}

function classifyGlyph(char: string): GlyphBox["anatomy"] {
  if (char >= "A" && char <= "Z") return "cap";
  if (DESCENDERS.has(char)) return "desc";
  if (ASCENDERS.has(char)) return "asc";
  return "x-h";
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const OpticalSpecLoupe = forwardRef<OpticalSpecLoupeHandle, OpticalSpecLoupeProps>(
  function OpticalSpecLoupe(
    {
      word = "Typography",
      caption = "Rhythm, counter, and optical balance.",
      disabled = false,
      className = "",
    },
    ref
  ) {
    const uid = useId();
    const gridPatternId = `${uid}-grid`;
    const specularGradId = `${uid}-spec`;

    const stageRef = useRef<HTMLDivElement | null>(null);
    const wordRef = useRef<HTMLSpanElement | null>(null);
    const wordStrutRef = useRef<HTMLSpanElement | null>(null);
    const subRef = useRef<HTMLSpanElement | null>(null);
    const subStrutRef = useRef<HTMLSpanElement | null>(null);

    const loupeWrapRef = useRef<HTMLDivElement | null>(null);
    const magLayerRef = useRef<HTMLDivElement | null>(null);
    const hudPillRef = useRef<HTMLDivElement | null>(null);
    const hudTextRef = useRef<HTMLSpanElement | null>(null);
    const activeGlyphBoxRef = useRef<SVGRectElement | null>(null);
    const activeBracketGroupRef = useRef<SVGGElement | null>(null);
    const activeBracketLineRef = useRef<SVGLineElement | null>(null);
    const activeBracketLeftRef = useRef<SVGLineElement | null>(null);
    const activeBracketRightRef = useRef<SVGLineElement | null>(null);
    const activeBracketLabelRef = useRef<SVGTextElement | null>(null);

    const [metrics, setMetrics] = useState<StageMetrics | null>(null);
    const metricsRef = useRef<StageMetrics | null>(null);
    const [zoomHigh, setZoomHigh] = useState(false);
    const zoomHighRef = useRef(false);
    const [loupeVisibleState, setLoupeVisibleState] = useState(false);

    const reducedMotionRef = useRef(false);
    const activePointerIdRef = useRef<number | null>(null);
    const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
    const pointerDraggedRef = useRef(false);
    const keyboardActiveRef = useRef(false);

    const rafIdRef = useRef(0);
    const lastTsRef = useRef(0);
    const lastHudStrRef = useRef("");
    const lastActiveIdxRef = useRef(-2);

    const openSpringRef = useRef<Spring1D>({ x: 0, v: 0, target: 0 });
    const xSpringRef = useRef<Spring1D>({ x: 160, v: 0, target: 160 });
    const ySpringRef = useRef<Spring1D>({ x: 110, v: 0, target: 110 });
    const zoomSpringRef = useRef<Spring1D>({
      x: ZOOM_DEFAULT,
      v: 0,
      target: ZOOM_DEFAULT,
    });
    const hasSeededPosRef = useRef(false);

    const measureStage = useCallback(() => {
      const stageEl = stageRef.current;
      const wordEl = wordRef.current;
      const strutEl = wordStrutRef.current;
      const subEl = subRef.current;
      const subStrutEl = subStrutRef.current;
      if (!stageEl || !wordEl || !strutEl) return;

      const stageRect = stageEl.getBoundingClientRect();
      if (stageRect.width <= 0 || stageRect.height <= 0) return;

      const wordRect = wordEl.getBoundingClientRect();
      const strutRect = strutEl.getBoundingClientRect();
      const cs = window.getComputedStyle(wordEl);
      const fontSizePx = parseFloat(cs.fontSize) || 38;

      const baselineY = strutRect.top - stageRect.top;

      // Exact optical font metrics via offscreen Canvas matching computed font
      let capAscent = fontSizePx * 0.72;
      let xAscent = fontSizePx * 0.52;
      let descDepth = fontSizePx * 0.22;

      if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const mCap = ctx.measureText("T");
          const mX = ctx.measureText("x");
          const mDesc = ctx.measureText("y");
          if (mCap.actualBoundingBoxAscent > 0) capAscent = mCap.actualBoundingBoxAscent;
          if (mX.actualBoundingBoxAscent > 0) xAscent = mX.actualBoundingBoxAscent;
          if (mDesc.actualBoundingBoxDescent > 0) descDepth = mDesc.actualBoundingBoxDescent;
        }
      }

      const capY = baselineY - capAscent;
      const xHeightY = baselineY - xAscent;
      const descenderY = baselineY + descDepth;

      // Measure native-kerned per-glyph boxes using Range on the intact Text node
      const glyphs: GlyphBox[] = [];
      const textNode = wordEl.firstChild;
      if (textNode && textNode.nodeType === Node.TEXT_NODE) {
        const str = textNode.textContent ?? "";
        const range = document.createRange();
        for (let i = 0; i < str.length; i += 1) {
          const ch = str[i];
          if (ch === " ") continue;
          range.setStart(textNode, i);
          range.setEnd(textNode, i + 1);
          const r = range.getBoundingClientRect();
          if (r.width <= 0) continue;
          const anatomy = classifyGlyph(ch);
          const top = anatomy === "cap" || anatomy === "asc" ? capY : xHeightY;
          const bottom = anatomy === "desc" ? descenderY : baselineY;
          glyphs.push({
            char: ch,
            left: r.left - stageRect.left,
            width: r.width,
            top,
            bottom,
            anatomy,
          });
        }
        range.detach();
      }

      const subRect = subEl?.getBoundingClientRect();
      const subStrutRect = subStrutEl?.getBoundingClientRect();

      const next: StageMetrics = {
        width: stageRect.width,
        height: stageRect.height,
        wordLeft: wordRect.left - stageRect.left,
        wordRight: wordRect.right - stageRect.left,
        baselineY,
        capY,
        xHeightY,
        descenderY,
        subTop: subRect ? subRect.top - stageRect.top : baselineY + 18,
        subBottom: subRect ? subRect.bottom - stageRect.top : baselineY + 34,
        subBaselineY: subStrutRect ? subStrutRect.top - stageRect.top : baselineY + 30,
        fontSizePx,
        glyphs,
      };

      metricsRef.current = next;
      setMetrics(next);

      if (!hasSeededPosRef.current) {
        xSpringRef.current.x = next.width * 0.5;
        xSpringRef.current.target = next.width * 0.5;
        ySpringRef.current.x = next.baselineY - xAscent * 0.4;
        ySpringRef.current.target = next.baselineY - xAscent * 0.4;
        hasSeededPosRef.current = true;
      }
    }, []);

    const applyFrame = useCallback(() => {
      const m = metricsRef.current;
      const wrapEl = loupeWrapRef.current;
      const magEl = magLayerRef.current;
      if (!m || !wrapEl || !magEl) return;

      const open = clamp(openSpringRef.current.x, 0, 1.15);
      const lx = xSpringRef.current.x;
      const ly = ySpringRef.current.x;
      const zoom = clamp(zoomSpringRef.current.x, 1.2, 3);

      const visible = open > 0.008;
      if (!visible) {
        wrapEl.style.opacity = "0";
        wrapEl.style.visibility = "hidden";
        wrapEl.style.transform = `translate(${(lx - LENS_RADIUS).toFixed(2)}px, ${(ly - LENS_RADIUS).toFixed(2)}px) scale(0.45)`;
        return;
      }

      const lensScale = 0.48 + 0.52 * open;
      const lensOpacity = clamp(open * 1.15, 0, 1);

      wrapEl.style.visibility = "visible";
      wrapEl.style.opacity = lensOpacity.toFixed(3);
      wrapEl.style.transform = `translate(${(lx - LENS_RADIUS).toFixed(2)}px, ${(ly - LENS_RADIUS).toFixed(2)}px) scale(${lensScale.toFixed(4)})`;

      // Exact optical projection: stage point (lx, ly) maps to lens center (LENS_RADIUS, LENS_RADIUS)
      const tx = LENS_RADIUS - lx * zoom;
      const ty = LENS_RADIUS - ly * zoom;
      magEl.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${zoom.toFixed(4)})`;

      // Flip HUD pill above lens if close to bottom stage edge
      const hudEl = hudPillRef.current;
      if (hudEl) {
        const flipAbove = ly + LENS_RADIUS + 30 > m.height;
        hudEl.style.transform = flipAbove
          ? `translate(-50%, ${-(LENS_SIZE + 28)}px)`
          : "translate(-50%, 7px)";
      }

      // Determine active glyph under crosshair
      let activeIdx = -1;
      const inWordBand = ly >= m.capY - 14 && ly <= m.descenderY + 14;
      if (inWordBand) {
        for (let i = 0; i < m.glyphs.length; i += 1) {
          const g = m.glyphs[i];
          if (lx >= g.left - 1.5 && lx <= g.left + g.width + 1.5) {
            activeIdx = i;
            break;
          }
        }
      }

      if (activeIdx !== lastActiveIdxRef.current) {
        lastActiveIdxRef.current = activeIdx;
        const boxEl = activeGlyphBoxRef.current;
        const brkGroup = activeBracketGroupRef.current;
        if (activeIdx >= 0 && boxEl && brkGroup) {
          const g = m.glyphs[activeIdx];
          boxEl.setAttribute("x", g.left.toFixed(2));
          boxEl.setAttribute("y", g.top.toFixed(2));
          boxEl.setAttribute("width", g.width.toFixed(2));
          boxEl.setAttribute("height", Math.max(2, g.bottom - g.top).toFixed(2));
          boxEl.style.opacity = "1";

          const brkY = m.capY - 6.5;
          activeBracketLineRef.current?.setAttribute("x1", g.left.toFixed(2));
          activeBracketLineRef.current?.setAttribute("x2", (g.left + g.width).toFixed(2));
          activeBracketLineRef.current?.setAttribute("y1", brkY.toFixed(2));
          activeBracketLineRef.current?.setAttribute("y2", brkY.toFixed(2));

          activeBracketLeftRef.current?.setAttribute("x1", g.left.toFixed(2));
          activeBracketLeftRef.current?.setAttribute("x2", g.left.toFixed(2));
          activeBracketLeftRef.current?.setAttribute("y1", (brkY - 2.2).toFixed(2));
          activeBracketLeftRef.current?.setAttribute("y2", (brkY + 2.2).toFixed(2));

          activeBracketRightRef.current?.setAttribute("x1", (g.left + g.width).toFixed(2));
          activeBracketRightRef.current?.setAttribute("x2", (g.left + g.width).toFixed(2));
          activeBracketRightRef.current?.setAttribute("y1", (brkY - 2.2).toFixed(2));
          activeBracketRightRef.current?.setAttribute("y2", (brkY + 2.2).toFixed(2));

          if (activeBracketLabelRef.current) {
            activeBracketLabelRef.current.setAttribute("x", (g.left + g.width / 2).toFixed(2));
            activeBracketLabelRef.current.setAttribute("y", (brkY - 3.6).toFixed(2));
            activeBracketLabelRef.current.textContent = `${g.width.toFixed(1)}`;
          }
          brkGroup.style.opacity = "1";
        } else {
          if (boxEl) boxEl.style.opacity = "0";
          if (brkGroup) brkGroup.style.opacity = "0";
        }
      }

      // Live HUD telemetry text
      const hudText = hudTextRef.current;
      if (hudText) {
        const zoomTag = `${zoom.toFixed(1)}×`;
        let nextStr: string;
        if (activeIdx >= 0) {
          const g = m.glyphs[activeIdx];
          nextStr = `‘${g.char}’  ${g.width.toFixed(1)}px  ·  ${g.anatomy}  ·  ${zoomTag}`;
        } else if (ly >= m.subTop - 6 && ly <= m.subBottom + 6) {
          nextStr = `12px / 1.4  ·  BASE  ·  ${zoomTag}`;
        } else {
          nextStr = `x:${Math.round(lx)}  y:${Math.round(ly)}  ·  ${zoomTag}`;
        }
        if (nextStr !== lastHudStrRef.current) {
          lastHudStrRef.current = nextStr;
          hudText.textContent = nextStr;
        }
      }
    }, []);

    const tick = useCallback(
      (now: number) => {
        const dt = lastTsRef.current ? Math.min(0.032, (now - lastTsRef.current) / 1000) : 0.016;
        lastTsRef.current = now;

        if (reducedMotionRef.current) {
          openSpringRef.current.x = openSpringRef.current.target;
          openSpringRef.current.v = 0;
          xSpringRef.current.x = xSpringRef.current.target;
          xSpringRef.current.v = 0;
          ySpringRef.current.x = ySpringRef.current.target;
          ySpringRef.current.v = 0;
          zoomSpringRef.current.x = zoomSpringRef.current.target;
          zoomSpringRef.current.v = 0;
          applyFrame();
          rafIdRef.current = 0;
          return;
        }

        const movingOpen = stepSpring(openSpringRef.current, 360, 0.78, dt);
        const movingX = stepSpring(xSpringRef.current, 520, 0.86, dt);
        const movingY = stepSpring(ySpringRef.current, 520, 0.86, dt);
        const movingZoom = stepSpring(zoomSpringRef.current, 340, 0.8, dt);

        applyFrame();

        if (movingOpen || movingX || movingY || movingZoom) {
          rafIdRef.current = requestAnimationFrame(tick);
        } else {
          rafIdRef.current = 0;
          lastTsRef.current = 0;
        }
      },
      [applyFrame]
    );

    const wake = useCallback(() => {
      if (rafIdRef.current) return;
      lastTsRef.current = 0;
      rafIdRef.current = requestAnimationFrame(tick);
    }, [tick]);

    const moveToStagePoint = useCallback(
      (px: number, py: number, open = true, snapPosIfClosed = false) => {
        const m = metricsRef.current;
        if (!m) return;
        const cx = clamp(px, 16, Math.max(16, m.width - 16));
        const cy = clamp(py, 16, Math.max(16, m.height - 16));

        if (snapPosIfClosed && openSpringRef.current.x < 0.04) {
          xSpringRef.current.x = cx;
          xSpringRef.current.v = 0;
          ySpringRef.current.x = cy;
          ySpringRef.current.v = 0;
        }
        xSpringRef.current.target = cx;
        ySpringRef.current.target = cy;
        openSpringRef.current.target = open ? 1 : 0;
        setLoupeVisibleState(open);
        wake();
      },
      [wake]
    );

    const dismissLoupe = useCallback(() => {
      openSpringRef.current.target = 0;
      keyboardActiveRef.current = false;
      setLoupeVisibleState(false);
      wake();
    }, [wake]);

    const toggleZoom = useCallback(() => {
      const nextHigh = !zoomHighRef.current;
      zoomHighRef.current = nextHigh;
      setZoomHigh(nextHigh);
      zoomSpringRef.current.target = nextHigh ? ZOOM_HIGH : ZOOM_DEFAULT;
      wake();
    }, [wake]);

    useImperativeHandle(
      ref,
      () => ({
        setNormalizedLoupe(point) {
          const m = metricsRef.current;
          if (!point || !m) {
            dismissLoupe();
            return;
          }
          if (typeof point.zoom === "number") {
            zoomSpringRef.current.target = point.zoom;
          }
          moveToStagePoint(point.nx * m.width, point.ny * m.height, true, true);
        },
        toggleZoom,
        reset() {
          zoomHighRef.current = false;
          setZoomHigh(false);
          zoomSpringRef.current.target = ZOOM_DEFAULT;
          dismissLoupe();
        },
      }),
      [dismissLoupe, moveToStagePoint, toggleZoom]
    );

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      reducedMotionRef.current = mq.matches;
      const onChange = () => {
        reducedMotionRef.current = mq.matches;
      };
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }, []);

    useEffect(() => {
      measureStage();
      const stageEl = stageRef.current;
      if (!stageEl) return;

      const ro = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        measureStage();
      });
      ro.observe(stageEl);

      let cancelled = false;
      if (document.fonts && document.fonts.ready) {
        void document.fonts.ready.then(() => {
          if (!cancelled) measureStage();
        });
      }

      return () => {
        cancelled = true;
        ro.disconnect();
        if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      };
    }, [measureStage, word, caption]);

    useEffect(() => {
      applyFrame();
    }, [metrics, applyFrame]);

    const getLocalPoint = (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return null;
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.pointerType === "touch") return;
      const pt = getLocalPoint(e.clientX, e.clientY);
      if (!pt) return;
      moveToStagePoint(pt.x, pt.y, true, true);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (e.pointerType === "touch" && activePointerIdRef.current !== e.pointerId) return;
      const pt = getLocalPoint(e.clientX, e.clientY);
      if (!pt) return;

      if (pointerDownPosRef.current) {
        const dist = Math.hypot(
          pt.x - pointerDownPosRef.current.x,
          pt.y - pointerDownPosRef.current.y
        );
        if (dist > 6) pointerDraggedRef.current = true;
      }

      moveToStagePoint(pt.x, pt.y, true, false);
    };

    const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.pointerType === "touch") return;
      if (keyboardActiveRef.current) return;
      dismissLoupe();
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      const pt = getLocalPoint(e.clientX, e.clientY);
      if (!pt) return;
      activePointerIdRef.current = e.pointerId;
      pointerDownPosRef.current = pt;
      pointerDraggedRef.current = false;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
      moveToStagePoint(pt.x, pt.y, true, e.pointerType === "touch");
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (activePointerIdRef.current === e.pointerId) {
        activePointerIdRef.current = null;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release failures
        }
      }

      if (!pointerDraggedRef.current) {
        toggleZoom();
      } else if (e.pointerType === "touch") {
        dismissLoupe();
      }
      pointerDownPosRef.current = null;
      pointerDraggedRef.current = false;
    };

    const handlePointerCancel = () => {
      activePointerIdRef.current = null;
      pointerDownPosRef.current = null;
      pointerDraggedRef.current = false;
      dismissLoupe();
    };

    const handleFocus = () => {
      if (disabled) return;
      const m = metricsRef.current;
      if (!m) return;
      keyboardActiveRef.current = true;
      moveToStagePoint(m.width * 0.5, (m.capY + m.baselineY) * 0.5, true, true);
    };

    const handleBlur = () => {
      if (disabled) return;
      dismissLoupe();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const m = metricsRef.current;
      if (!m) return;

      const step = e.shiftKey ? 28 : 14;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        keyboardActiveRef.current = true;
        moveToStagePoint(xSpringRef.current.target + step, ySpringRef.current.target, true, false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        keyboardActiveRef.current = true;
        moveToStagePoint(xSpringRef.current.target - step, ySpringRef.current.target, true, false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        keyboardActiveRef.current = true;
        moveToStagePoint(xSpringRef.current.target, ySpringRef.current.target + step, true, false);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        keyboardActiveRef.current = true;
        moveToStagePoint(xSpringRef.current.target, ySpringRef.current.target - step, true, false);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleZoom();
      } else if (e.key === "Escape") {
        e.preventDefault();
        dismissLoupe();
      }
    };

    const typographyBlock = (isXray: boolean) => (
      <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
        <div className="relative inline-flex items-baseline">
          <span
            ref={isXray ? undefined : wordRef}
            className="text-[36px] leading-[1.08] font-medium tracking-[-0.036em] text-[#141414] sm:text-[38px] dark:text-[#FAFAFA]"
          >
            {word}
          </span>
          {!isXray ? (
            <span
              ref={wordStrutRef}
              aria-hidden="true"
              className="inline-block h-0 w-0 align-baseline"
            />
          ) : null}
        </div>
        <div className="relative mt-2 inline-flex items-baseline">
          <span
            ref={isXray ? undefined : subRef}
            className={`text-[12px] leading-[1.4] tracking-[-0.005em] ${
              isXray
                ? "text-[#525252] dark:text-[#A3A3A3]"
                : "text-[#6E6E6E] dark:text-[#8A8A8A]"
            }`}
          >
            {caption}
          </span>
          {!isXray ? (
            <span
              ref={subStrutRef}
              aria-hidden="true"
              className="inline-block h-0 w-0 align-baseline"
            />
          ) : null}
        </div>
      </div>
    );

    return (
      <div
        ref={stageRef}
        role="application"
        tabIndex={disabled ? -1 : 0}
        aria-label={`Optical typography loupe inspecting ${word}. Move pointer or use arrow keys to inspect metrics, click or press space to toggle magnification.`}
        aria-roledescription="optical magnifier"
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`relative h-full w-full touch-none overflow-hidden rounded-[inherit] select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-black/25 dark:focus-visible:ring-white/30 ${
          disabled ? "cursor-default" : loupeVisibleState ? "cursor-none" : "cursor-crosshair"
        } ${className}`}
      >
        {/* Base Resting Typography Layer */}
        {typographyBlock(false)}

        {/* Floating Optical Glass Loupe */}
        <div
          ref={loupeWrapRef}
          aria-hidden="true"
          style={{
            width: LENS_SIZE,
            height: LENS_SIZE,
            opacity: 0,
            visibility: "hidden",
            transformOrigin: "50% 50%",
          }}
          className="pointer-events-none absolute top-0 left-0 z-20"
        >
          {/* Circular Glass Aperture */}
          <div className="relative h-full w-full overflow-hidden rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.14] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.18),0_2px_6px_rgba(0,0,0,0.08)] dark:bg-[#191919] dark:ring-white/[0.2] dark:shadow-none">
            {/* Magnified 1:1 Synchronized Blueprint + Typography Stage */}
            <div
              ref={magLayerRef}
              style={{
                width: metrics?.width ?? 320,
                height: metrics?.height ?? 220,
                transformOrigin: "0 0",
              }}
              className="pointer-events-none absolute top-0 left-0"
            >
              {/* Crisp Architectural Spec Overlay */}
              {metrics ? (
                <svg
                  width={metrics.width}
                  height={metrics.height}
                  viewBox={`0 0 ${metrics.width} ${metrics.height}`}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <pattern
                      id={gridPatternId}
                      width="8"
                      height="8"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 8 0 L 0 0 0 8"
                        fill="none"
                        className="stroke-black/[0.045] dark:stroke-white/[0.055]"
                        strokeWidth="0.6"
                      />
                    </pattern>
                  </defs>

                  <rect
                    x="0"
                    y="0"
                    width={metrics.width}
                    height={metrics.height}
                    fill={`url(#${gridPatternId})`}
                  />

                  {/* Per-Glyph Advance Slot Verticals */}
                  {metrics.glyphs.map((g, idx) => (
                    <g key={`${g.char}-${idx}`}>
                      <line
                        x1={g.left}
                        y1={metrics.capY - 3}
                        x2={g.left}
                        y2={metrics.descenderY + 3}
                        className="stroke-black/[0.1] dark:stroke-white/[0.11]"
                        strokeWidth="0.55"
                        strokeDasharray="1.5 1.5"
                      />
                      {idx === metrics.glyphs.length - 1 ? (
                        <line
                          x1={g.left + g.width}
                          y1={metrics.capY - 3}
                          x2={g.left + g.width}
                          y2={metrics.descenderY + 3}
                          className="stroke-black/[0.1] dark:stroke-white/[0.11]"
                          strokeWidth="0.55"
                          strokeDasharray="1.5 1.5"
                        />
                      ) : null}
                    </g>
                  ))}

                  {/* Cap-Height Guide */}
                  <line
                    x1={0}
                    y1={metrics.capY}
                    x2={metrics.width}
                    y2={metrics.capY}
                    className="stroke-[#2563EB]/55 dark:stroke-[#60A5FA]/55"
                    strokeWidth="0.6"
                    strokeDasharray="2.5 2"
                  />
                  <text
                    x={metrics.wordLeft - 6}
                    y={metrics.capY + 2}
                    textAnchor="end"
                    className="fill-[#2563EB]/85 font-mono text-[5.5px] font-medium dark:fill-[#60A5FA]/85"
                  >
                    CAP
                  </text>

                  {/* x-Height Guide */}
                  <line
                    x1={0}
                    y1={metrics.xHeightY}
                    x2={metrics.width}
                    y2={metrics.xHeightY}
                    className="stroke-[#0284C7]/50 dark:stroke-[#38BDF8]/50"
                    strokeWidth="0.6"
                    strokeDasharray="2 2"
                  />
                  <text
                    x={metrics.wordRight + 5}
                    y={metrics.xHeightY + 2}
                    textAnchor="start"
                    className="fill-[#0284C7]/85 font-mono text-[5.5px] font-medium dark:fill-[#38BDF8]/85"
                  >
                    x-H
                  </text>

                  {/* Primary Baseline (Swiss Vermilion) */}
                  <line
                    x1={0}
                    y1={metrics.baselineY}
                    x2={metrics.width}
                    y2={metrics.baselineY}
                    className="stroke-[#E11D48]/75 dark:stroke-[#FB7185]/75"
                    strokeWidth="0.7"
                  />
                  <text
                    x={metrics.wordLeft - 6}
                    y={metrics.baselineY + 2}
                    textAnchor="end"
                    className="fill-[#E11D48]/90 font-mono text-[5.5px] font-medium dark:fill-[#FB7185]/90"
                  >
                    BASE
                  </text>

                  {/* Descender Guide */}
                  <line
                    x1={0}
                    y1={metrics.descenderY}
                    x2={metrics.width}
                    y2={metrics.descenderY}
                    className="stroke-black/[0.24] dark:stroke-white/[0.26]"
                    strokeWidth="0.55"
                    strokeDasharray="2 2"
                  />
                  <text
                    x={metrics.wordRight + 5}
                    y={metrics.descenderY + 2}
                    textAnchor="start"
                    className="fill-black/50 font-mono text-[5.5px] font-medium dark:fill-white/50"
                  >
                    DESC
                  </text>

                  {/* Sub-line Baseline */}
                  <line
                    x1={metrics.wordLeft - 14}
                    y1={metrics.subBaselineY}
                    x2={metrics.wordRight + 14}
                    y2={metrics.subBaselineY}
                    className="stroke-[#E11D48]/40 dark:stroke-[#FB7185]/40"
                    strokeWidth="0.55"
                    strokeDasharray="2 2"
                  />

                  {/* Active Glyph Highlight Box (mutated smoothly in rAF) */}
                  <rect
                    ref={activeGlyphBoxRef}
                    x={0}
                    y={0}
                    width={0}
                    height={0}
                    rx={1.5}
                    style={{ opacity: 0 }}
                    className="fill-[#E11D48]/[0.08] stroke-[#E11D48]/70 dark:fill-[#FB7185]/[0.11] dark:stroke-[#FB7185]/75"
                    strokeWidth="0.7"
                  />

                  {/* Active Glyph Advance Width Dimension Bracket */}
                  <g ref={activeBracketGroupRef} style={{ opacity: 0 }}>
                    <line
                      ref={activeBracketLineRef}
                      className="stroke-[#E11D48]/80 dark:stroke-[#FB7185]/85"
                      strokeWidth="0.6"
                    />
                    <line
                      ref={activeBracketLeftRef}
                      className="stroke-[#E11D48]/80 dark:stroke-[#FB7185]/85"
                      strokeWidth="0.6"
                    />
                    <line
                      ref={activeBracketRightRef}
                      className="stroke-[#E11D48]/80 dark:stroke-[#FB7185]/85"
                      strokeWidth="0.6"
                    />
                    <text
                      ref={activeBracketLabelRef}
                      textAnchor="middle"
                      className="fill-[#E11D48] font-mono text-[5.8px] font-semibold dark:fill-[#FB7185]"
                    />
                  </g>
                </svg>
              ) : null}

              {/* Magnified Typography Layer */}
              <div className="relative z-10 h-full w-full">{typographyBlock(true)}</div>
            </div>

            {/* Precision Optical Reticle, Cardinal Ticks & Subtle Glass Specular */}
            <svg
              width={LENS_SIZE}
              height={LENS_SIZE}
              viewBox={`0 0 ${LENS_SIZE} ${LENS_SIZE}`}
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            >
              <defs>
                <linearGradient id={specularGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                  <stop offset="32%" stopColor="#FFFFFF" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Soft Top-Left Glass Reflection */}
              <circle
                cx={LENS_RADIUS}
                cy={LENS_RADIUS}
                r={LENS_RADIUS - 1}
                fill={`url(#${specularGradId})`}
                className="opacity-70 dark:opacity-25"
              />

              {/* Inner Optical Rim */}
              <circle
                cx={LENS_RADIUS}
                cy={LENS_RADIUS}
                r={LENS_RADIUS - 1.5}
                fill="none"
                className="stroke-black/[0.06] dark:stroke-white/[0.09]"
                strokeWidth="1"
              />

              {/* 4 Cardinal Optical Ticks */}
              <line
                x1={LENS_RADIUS}
                y1={2}
                x2={LENS_RADIUS}
                y2={6}
                className="stroke-black/30 dark:stroke-white/35"
                strokeWidth="1"
              />
              <line
                x1={LENS_RADIUS}
                y1={LENS_SIZE - 6}
                x2={LENS_RADIUS}
                y2={LENS_SIZE - 2}
                className="stroke-black/30 dark:stroke-white/35"
                strokeWidth="1"
              />
              <line
                x1={2}
                y1={LENS_RADIUS}
                x2={6}
                y2={LENS_RADIUS}
                className="stroke-black/30 dark:stroke-white/35"
                strokeWidth="1"
              />
              <line
                x1={LENS_SIZE - 6}
                y1={LENS_RADIUS}
                x2={LENS_SIZE - 2}
                y2={LENS_RADIUS}
                className="stroke-black/30 dark:stroke-white/35"
                strokeWidth="1"
              />

              {/* Center Precision Crosshair (gapped center so glyph edge stays clear) */}
              <line
                x1={LENS_RADIUS - 9}
                y1={LENS_RADIUS}
                x2={LENS_RADIUS - 3}
                y2={LENS_RADIUS}
                className="stroke-[#E11D48]/65 dark:stroke-[#FB7185]/70"
                strokeWidth="0.9"
              />
              <line
                x1={LENS_RADIUS + 3}
                y1={LENS_RADIUS}
                x2={LENS_RADIUS + 9}
                y2={LENS_RADIUS}
                className="stroke-[#E11D48]/65 dark:stroke-[#FB7185]/70"
                strokeWidth="0.9"
              />
              <line
                x1={LENS_RADIUS}
                y1={LENS_RADIUS - 9}
                x2={LENS_RADIUS}
                y2={LENS_RADIUS - 3}
                className="stroke-[#E11D48]/65 dark:stroke-[#FB7185]/70"
                strokeWidth="0.9"
              />
              <line
                x1={LENS_RADIUS}
                y1={LENS_RADIUS + 3}
                x2={LENS_RADIUS}
                y2={LENS_RADIUS + 9}
                className="stroke-[#E11D48]/65 dark:stroke-[#FB7185]/70"
                strokeWidth="0.9"
              />
            </svg>
          </div>

          {/* Live Metric Readout Pill */}
          <div
            ref={hudPillRef}
            style={{ transform: "translate(-50%, 7px)" }}
            className="pointer-events-none absolute top-full left-1/2 flex h-[20px] items-center rounded-full bg-[#141414] px-2 font-mono text-[9.5px] leading-none font-medium whitespace-nowrap text-[#FAFAFA] tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.16)] dark:bg-[#262626] dark:text-[#F5F5F5] dark:ring-1 dark:ring-white/[0.12] dark:shadow-none"
          >
            <span ref={hudTextRef}>1.7×</span>
          </div>
        </div>

        {/* Accessible screen-reader announcement for zoom changes */}
        <span className="sr-only" role="status" aria-live="polite">
          {loupeVisibleState ? `Magnification ${zoomHigh ? "2.4x" : "1.7x"}` : ""}
        </span>
      </div>
    );
  }
);
