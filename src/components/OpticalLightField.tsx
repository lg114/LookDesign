"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface OpticalLightFieldProps {
  /** Pause animation while a modal covers the bench */
  suspended?: boolean;
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Sculpted Cobalt Silk Shader (LookDesign Original):
 * Continuous anisotropic silk heightfield lit with real surface normals:
 * - Anchored in Warm Obsidian (#070706) troughs
 * - Swept by Sapphire & LookDesign Cobalt (#5B86FF) key studio light
 * - Grazing ice-blue & archival ivory (#F7F6F3 / #EBF1FF) rim glint along the sharpest crests
 */
const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.0;
  v += 0.62 * vnoise(p);
  p = m * p * 2.03 + vec2(3.1, 1.7);
  v += 0.38 * vnoise(p);
  return v;
}

float silkHeight(vec2 p, float t) {
  // Curved architectural canopy: convex arch with a gentle asymmetric S-sweep
  float archBend = 0.38 * p.x * p.x + 0.16 * sin(p.x * 1.85 - 0.40);
  vec2 curved = vec2(p.x * 0.88, p.y + archBend);

  // Anisotropic stretch along the curved ribbon axis
  vec2 flow = vec2(curved.x * 0.78, curved.y * 1.46);

  // Two-channel fluid warp for organic silk drape without repetition
  vec2 warp = vec2(
    fbm2(flow * 1.02 + vec2(t * 0.16, -t * 0.11)),
    fbm2(flow * 1.02 + vec2(-t * 0.13, t * 0.15) + vec2(5.2, 1.9))
  );

  vec2 q = flow + (warp - 0.5) * 1.18;

  // Layered curved silk ribbons: broad sweeping arch fold, counter-drape, and fine satin ripple
  float f1 = sin(q.y * 3.05 + q.x * 0.65 - t * 0.54 + warp.x * 2.10);
  float f2 = cos(q.y * 5.20 - q.x * 0.85 + t * 0.38 + warp.y * 1.75);
  float f3 = sin(q.y * 8.40 + q.x * 1.40 - t * 0.70);

  float combined = 0.58 * f1 + 0.30 * f2 + 0.12 * f3;
  // Softly compress crests so folds read as smooth liquid satin rather than harsh ridges
  return 0.5 + 0.5 * (combined / (1.0 + 0.25 * abs(combined)));
}

vec3 tonemap(vec3 c) {
  c = max(c, 0.0);
  return (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
}

void main() {
  vec2 res = max(u_resolution, vec2(1.0));
  float minDim = min(res.x, res.y);
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / minDim;

  // Slight tilt so the curved silk canopy enters calmly on the left and blooms through center-right
  float ang = 0.14;
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 p = mat2(cs, -sn, sn, cs) * (uv * 1.08);
  p += vec2(-0.08, -0.06);

  float t = u_time;

  // 3-tap forward difference heightfield for real 3D silk surface normals
  float eps = 0.016;
  float h0 = silkHeight(p, t);
  float hX = silkHeight(p + vec2(eps, 0.0), t);
  float hY = silkHeight(p + vec2(0.0, eps), t);

  vec3 n = normalize(vec3((h0 - hX) / eps * 0.30, (h0 - hY) / eps * 0.30, 1.0));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);

  // Fixed dual studio lights so the silk flows calmly without cursor-induced drift
  vec3 keyLight = normalize(vec3(0.52, 0.56, 0.76));
  vec3 rimLight = normalize(vec3(-0.76, 0.44, 0.48));

  float diffKey = max(dot(n, keyLight), 0.0);
  float diffRim = max(dot(n, rimLight), 0.0);

  vec3 halfKey = normalize(keyLight + viewDir);
  vec3 halfRim = normalize(rimLight + viewDir);
  float satinSheen = pow(max(dot(n, halfKey), 0.0), 7.5);
  float silkGlint  = pow(max(dot(n, halfKey), 0.0), 28.0);
  float ivoryEdge  = pow(max(dot(n, halfRim), 0.0), 22.0);
  float fresnel    = pow(1.0 - max(dot(n, viewDir), 0.0), 2.4);

  // LookDesign palette: Warm Obsidian + Deep Sapphire + Cobalt #5B86FF + subtle Ice Blue + Ivory rim
  vec3 obsidian   = vec3(0.027, 0.027, 0.024);
  vec3 deepNavy   = vec3(0.022, 0.088, 0.300);
  vec3 sapphire   = vec3(0.082, 0.285, 0.880);
  vec3 cobalt     = vec3(0.357, 0.525, 1.000);
  vec3 iceBlue    = vec3(0.420, 0.785, 1.000);
  vec3 pearlIvory = vec3(0.940, 0.955, 0.990);

  // Sculpted troughs & luminous satin flanks
  float foldMask = smoothstep(0.14, 0.92, h0);
  float crestMask = smoothstep(0.46, 0.96, h0);
  vec3 col = mix(obsidian, deepNavy, foldMask * (0.45 + 0.55 * diffKey));
  col += sapphire * satinSheen * (0.42 + 0.72 * foldMask);
  col += cobalt * (silkGlint * 0.90 + fresnel * 0.36 * diffKey);
  // Subtle ice-blue temperature sheen along grazing slopes & crest shoulder
  col += iceBlue * (fresnel * diffRim * 0.44 + ivoryEdge * 0.30 + silkGlint * 0.24 * crestMask);
  // Crisp, restrained cool-ivory highlight strictly on grazing crests (echoes left white pupil)
  col += pearlIvory * (ivoryEdge * 0.26 + silkGlint * 0.18) * crestMask;
  // Subtle secondary sapphire bounce in the upper-left curve
  col += deepNavy * diffRim * 0.22;

  // Spatial lighting balance: calm behind top-left logo, richer cobalt drape across upper-center/right
  float sweepBias = smoothstep(-1.05, 0.65, uv.x) * 0.52 + 0.48;
  float crownLift = exp(-pow((uv.y - 0.12) * 1.35, 2.0));
  col = mix(obsidian, col, clamp(sweepBias * (0.68 + 0.36 * crownLift), 0.0, 1.0));

  col = tonemap(col * 1.18);

  // Fine static-per-pixel dither grain to eliminate 8-bit dark-gradient banding
  float grain = (hash12(gl_FragCoord.xy + fract(t * 0.03) * 17.0) - 0.5) * 0.022;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const MAX_CANVAS_PIXELS = 900_000;

/**
 * Sculptural WebGL1 Silk-Wave Background tailored to LookDesign's Dual-Pupil palette:
 * - Zero dependencies, single fullscreen triangle, capped pixel budget (<= 900k px, DPR <= 1.5).
 * - Automatically pauses offscreen, on hidden tab, or when a modal covers the bench.
 * - Renders a single calm static frame under `prefers-reduced-motion: reduce`.
 * - Falls back cleanly to a subtle cobalt CSS sheen if WebGL is unavailable.
 */
export function OpticalLightField({ suspended = false }: OpticalLightFieldProps) {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const syncLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;

    let rafId = 0;
    let disposed = false;
    let isVisible = true;
    let elapsedSec = 2.4; // Start on an expressive silk fold at t=0
    let lastTs = performance.now();

    const cleanupGl = () => {
      if (!gl) return;
      if (buffer) {
        gl.deleteBuffer(buffer);
        buffer = null;
      }
      if (program) {
        gl.deleteProgram(program);
        program = null;
      }
    };

    const resizeCanvas = () => {
      if (!canvas || !container || !gl) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      let w = Math.max(1, Math.round(rect.width * dpr));
      let h = Math.max(1, Math.round(rect.height * dpr));
      const total = w * h;
      if (total > MAX_CANVAS_PIXELS) {
        const scale = Math.sqrt(MAX_CANVAS_PIXELS / total);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = () => {
      if (!gl || !program || gl.isContextLost()) return;
      gl.useProgram(program);
      if (uResLoc) gl.uniform2f(uResLoc, canvas.width, canvas.height);
      if (uTimeLoc) gl.uniform1f(uTimeLoc, elapsedSec);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const initGl = (): boolean => {
      const ctx = canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });
      if (!ctx) return false;
      gl = ctx;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return false;
      }

      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return false;
      }

      program = prog;
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, "a_pos");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      uResLoc = gl.getUniformLocation(program, "u_resolution");
      uTimeLoc = gl.getUniformLocation(program, "u_time");

      resizeCanvas();
      drawFrame();
      setWebglReady(true);
      return true;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !gl || gl.isContextLost()) return;

      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (!reducedRef.current && !suspendedRef.current && isVisible && !document.hidden) {
        elapsedSec += dt * 0.36;
        drawFrame();
        rafId = requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (disposed || rafId || !gl || gl.isContextLost()) return;
      if (reducedRef.current) {
        drawFrame();
        return;
      }
      if (!suspendedRef.current && isVisible && !document.hidden) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const syncLoop = () => {
      if (suspendedRef.current || reducedRef.current || !isVisible || document.hidden) {
        stopLoop();
        if (reducedRef.current) drawFrame();
      } else {
        ensureLoop();
      }
    };
    syncLoopRef.current = syncLoop;

    if (!initGl()) {
      setWebglReady(false);
      return;
    }

    const ro = new ResizeObserver(() => {
      resizeCanvas();
      drawFrame();
    });
    ro.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) ensureLoop();
        else stopLoop();
      },
      { rootMargin: "120px" }
    );
    io.observe(container);

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else ensureLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      stopLoop();
      setWebglReady(false);
    };
    const onContextRestored = () => {
      cleanupGl();
      if (initGl()) ensureLoop();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    ensureLoop();

    return () => {
      disposed = true;
      syncLoopRef.current = null;
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      cleanupGl();
    };
  }, []);

  // Pause cleanly when a modal opens or reduced-motion turns on, and resume deterministically on close.
  useEffect(() => {
    syncLoopRef.current?.();
  }, [suspended, reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="optical-silk-bg pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      style={{
        maskImage:
          "linear-gradient(to bottom, #000 0%, rgba(0, 0, 0, 0.96) 54%, rgba(0, 0, 0, 0.56) 78%, rgba(0, 0, 0, 0.12) 93%, rgba(0, 0, 0, 0) 100%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, #000 0%, rgba(0, 0, 0, 0.96) 54%, rgba(0, 0, 0, 0.56) 78%, rgba(0, 0, 0, 0.12) 93%, rgba(0, 0, 0, 0) 100%)",
      }}
    >
      {/* Clean static CSS fallback shown before WebGL mounts or if GPU context is unavailable */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: webglReady ? 0 : 1,
          background:
            "radial-gradient(ellipse 68% 58% at 72% 18%, rgba(91, 134, 255, 0.24) 0%, rgba(28, 58, 168, 0.12) 42%, rgba(7, 7, 6, 0) 76%), radial-gradient(ellipse 52% 46% at 20% 10%, rgba(247, 246, 243, 0.08) 0%, rgba(7, 7, 6, 0) 72%)",
        }}
      />

      {/* Fullscreen WebGL1 folded-silk optical shader */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
        style={{ opacity: webglReady ? 1 : 0 }}
      />
    </div>
  );
}
