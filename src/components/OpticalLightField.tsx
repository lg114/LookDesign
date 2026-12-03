"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

const VERT = `attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}`;

/**
 * Sculpted Cobalt Silk Shader (LookDesign Original):
 * Continuous anisotropic silk canopy lit with 3D surface normals:
 * - Warm Obsidian (#070706) troughs, Sapphire & Cobalt (#5B86FF) key studio sweep
 * - Grazing ice-blue & pearl-ivory (#F7F6F3) rim glint along the sharpest satin crests
 */
const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  float v = 0.62 * vnoise(p);
  p = m * p * 2.03 + vec2(3.1, 1.7);
  return v + 0.38 * vnoise(p);
}

float silkHeight(vec2 p, float t) {
  float archBend = 0.38 * p.x * p.x + 0.16 * sin(p.x * 1.85 - 0.40);
  vec2 flow = vec2(p.x * 0.88 * 0.78, (p.y + archBend) * 1.46);
  vec2 warp = vec2(
    fbm2(flow * 1.02 + vec2(t * 0.16, -t * 0.11)),
    fbm2(flow * 1.02 + vec2(-t * 0.13, t * 0.15) + vec2(5.2, 1.9))
  );
  vec2 q = flow + (warp - 0.5) * 1.18;
  float f1 = sin(q.y * 3.05 + q.x * 0.65 - t * 0.54 + warp.x * 2.10);
  float f2 = cos(q.y * 5.20 - q.x * 0.85 + t * 0.38 + warp.y * 1.75);
  float f3 = sin(q.y * 8.40 + q.x * 1.40 - t * 0.70);
  float c = 0.58 * f1 + 0.30 * f2 + 0.12 * f3;
  return 0.5 + 0.5 * (c / (1.0 + 0.25 * abs(c)));
}

vec3 tonemap(vec3 c) {
  c = max(c, 0.0);
  return (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
}

void main() {
  vec2 res = max(u_res, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  vec2 p = mat2(0.9902, -0.1395, 0.1395, 0.9902) * (uv * 1.08) + vec2(-0.08, -0.06);

  float eps = 0.016;
  float h0 = silkHeight(p, u_time);
  float hX = silkHeight(p + vec2(eps, 0.0), u_time);
  float hY = silkHeight(p + vec2(0.0, eps), u_time);

  vec3 n = normalize(vec3((h0 - hX) / eps * 0.30, (h0 - hY) / eps * 0.30, 1.0));
  vec3 vDir = vec3(0.0, 0.0, 1.0);
  vec3 keyL = normalize(vec3(0.52, 0.56, 0.76));
  vec3 rimL = normalize(vec3(-0.76, 0.44, 0.48));

  float diffKey = max(dot(n, keyL), 0.0);
  float diffRim = max(dot(n, rimL), 0.0);
  float satinSheen = pow(max(dot(n, normalize(keyL + vDir)), 0.0), 7.5);
  float silkGlint  = pow(max(dot(n, normalize(keyL + vDir)), 0.0), 28.0);
  float ivoryEdge  = pow(max(dot(n, normalize(rimL + vDir)), 0.0), 22.0);
  float fresnel    = pow(1.0 - max(dot(n, vDir), 0.0), 2.4);

  vec3 obsidian = vec3(0.027, 0.027, 0.024);
  vec3 deepNavy = vec3(0.022, 0.088, 0.300);
  float foldMask = smoothstep(0.14, 0.92, h0);
  float crestMask = smoothstep(0.46, 0.96, h0);

  vec3 col = mix(obsidian, deepNavy, foldMask * (0.45 + 0.55 * diffKey));
  col += vec3(0.082, 0.285, 0.880) * satinSheen * (0.42 + 0.72 * foldMask);
  col += vec3(0.357, 0.525, 1.000) * (silkGlint * 0.90 + fresnel * 0.36 * diffKey);
  col += vec3(0.420, 0.785, 1.000) * (fresnel * diffRim * 0.44 + ivoryEdge * 0.30 + silkGlint * 0.24 * crestMask);
  col += vec3(0.940, 0.955, 0.990) * (ivoryEdge * 0.26 + silkGlint * 0.18) * crestMask;
  col += deepNavy * diffRim * 0.22;

  float sweepBias = smoothstep(-1.05, 0.65, uv.x) * 0.52 + 0.48;
  float crownLift = exp(-pow((uv.y - 0.12) * 1.35, 2.0));
  col = tonemap(mix(obsidian, col, clamp(sweepBias * (0.68 + 0.36 * crownLift), 0.0, 1.0)) * 1.18);

  float grain = (hash12(gl_FragCoord.xy + fract(u_time * 0.03) * 17.0) - 0.5) * 0.022;
  gl_FragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}`;

const MAX_PIXELS = 520_000;

export function OpticalLightField({ suspended = false }: { suspended?: boolean }) {
  const reducedMotion = usePrefersReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  const stateRef = useRef({ suspended, reducedMotion, inView: true });
  stateRef.current = { suspended, reducedMotion, inView: stateRef.current.inView };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current, canvas = canvasRef.current;
    if (!host || !canvas) return;

    let gl: WebGLRenderingContext | null = null;
    let prog: WebGLProgram | null = null;
    let buf: WebGLBuffer | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let rafId = 0, elapsed = 2.4, lastTs = 0;

    const cleanup = () => {
      if (!gl) return;
      if (buf) { gl.deleteBuffer(buf); buf = null; }
      if (prog) { gl.deleteProgram(prog); prog = null; }
    };

    const resize = () => {
      if (!gl) return;
      const r = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      let w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (w * h > MAX_PIXELS) {
        const s = Math.sqrt(MAX_PIXELS / (w * h));
        w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
      }
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    };

    const draw = () => {
      if (!gl || !prog) return;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const init = () => {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
      if (!gl) return false;
      const compile = (type: number, src: string) => {
        const s = gl!.createShader(type);
        if (!s) return null;
        gl!.shaderSource(s, src); gl!.compileShader(s);
        return gl!.getShaderParameter(s, gl!.COMPILE_STATUS) ? s : (gl!.deleteShader(s), null);
      };
      const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
      prog = vs && fs ? gl.createProgram() : null;
      if (!prog || !vs || !fs) return false;
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a_pos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, "u_res");
      uTime = gl.getUniformLocation(prog, "u_time");
      resize(); draw(); setReady(true);
      return true;
    };

    const stop = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } lastTs = 0; };
    const tick = (now: number) => {
      rafId = 0;
      const { suspended: s, reducedMotion: rm, inView: v } = stateRef.current;
      if (s || rm || !v || document.hidden) return;
      if (lastTs) elapsed += Math.min(0.05, (now - lastTs) * 0.001);
      lastTs = now;
      draw();
      rafId = requestAnimationFrame(tick);
    };
    const sync = () => {
      const { suspended: s, reducedMotion: rm, inView: v } = stateRef.current;
      if (s || rm || !v || document.hidden || !gl || !prog) {
        stop();
        if (rm) draw();
      } else if (!rafId) rafId = requestAnimationFrame(tick);
    };

    if (!init()) return;
    syncRef.current = sync;
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => { stateRef.current.inView = Boolean(e?.isIntersecting); sync(); }, { threshold: 0.01 });
    io.observe(host);
    const onLost = (e: Event) => { e.preventDefault(); stop(); setReady(false); };
    const onRestored = () => { cleanup(); if (init()) sync(); };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      syncRef.current = null; stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      cleanup();
    };
  }, []);

  useEffect(() => { syncRef.current?.(); }, [suspended, reducedMotion]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="optical-silk-bg pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      style={{
        maskImage: "linear-gradient(to bottom, #000 0%, rgba(0, 0, 0, 0.96) 54%, rgba(0, 0, 0, 0.56) 78%, rgba(0, 0, 0, 0.12) 93%, rgba(0, 0, 0, 0) 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, #000 0%, rgba(0, 0, 0, 0.96) 54%, rgba(0, 0, 0, 0.56) 78%, rgba(0, 0, 0, 0.12) 93%, rgba(0, 0, 0, 0) 100%)",
      }}
    >
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: ready ? 0 : 1,
          background: "radial-gradient(ellipse 68% 58% at 72% 18%, rgba(91, 134, 255, 0.24) 0%, rgba(28, 58, 168, 0.12) 42%, rgba(7, 7, 6, 0) 76%), radial-gradient(ellipse 52% 46% at 20% 10%, rgba(247, 246, 243, 0.08) 0%, rgba(7, 7, 6, 0) 72%)",
        }}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" style={{ opacity: ready ? 1 : 0 }} />
    </div>
  );
}
