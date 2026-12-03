"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

const VERT = `attribute vec2 aPos;varying vec2 vUv;void main(){vUv=aPos*.5+.5;gl_Position=vec4(aPos,0.,1.);}`;
const FRAG = `
precision mediump float;varying vec2 vUv;uniform vec2 uRes;uniform float uTime;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return .65*vn(p)+.35*vn(p*2.03+vec2(17.1,31.7));}
float silk(vec2 p,float t){
  vec2 d=vec2(fbm(p*.72+vec2(t*.12,-t*.09)),fbm(p*.72+vec2(-t*.1,t*.11)+4.2));
  vec2 q=p+vec2(d.x-.5,d.y-.5)*1.45;
  return smoothstep(-.8,.9,sin(q.x*1.35+q.y*.6+t*.28+d.x*2.4)*.58+cos(q.x*.8-q.y*1.25-t*.22+d.y*2.1)*.42)*.7+.3*d.y;
}
void main(){
  float t=uTime*.14,asp=uRes.x/max(uRes.y,1.);
  vec2 p=(vUv-vec2(.52,.42))*vec2(asp,1.)*2.1;
  float h0=silk(p,t),hx=silk(p+vec2(.022,0.),t),hy=silk(p+vec2(0.,.022),t);
  vec3 n=normalize(vec3((h0-hx)/.022,(h0-hy)/.022,1.65));
  vec3 l1=normalize(vec3(-.48,.62,.62)),l2=normalize(vec3(.65,-.38,.58));
  float wrap=max(0.,(dot(n,l1)+.4)/1.4),spec=pow(max(dot(n,normalize(l1+vec3(0.,0.,1.))),0.),12.)*.6,rim=pow(max(dot(n,l2),0.),2.2)*.42;
  float mask=smoothstep(0.,.65,clamp(1.-length((vUv-vec2(.5,.43))*vec2(1.,1.12))*.95,0.,1.))*(1.-smoothstep(.76,1.,vUv.y));
  vec3 col=vec3(.027,.027,.024)+vec3(.05,.10,.30)*(wrap*.55+.22)*mask+vec3(.22,.38,.92)*pow(wrap,1.8)*.72*mask+vec3(.36,.52,1.)*spec*mask+vec3(.14,.26,.68)*rim*mask;
  gl_FragColor=vec4(col,1.);
}`;

export function OpticalLightField({ suspended = false }: { suspended?: boolean }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [fallback, setFallback] = useState(false);
  const stateRef = useRef({ suspended, reducedMotion, inView: true });
  stateRef.current = { suspended, reducedMotion, inView: stateRef.current.inView };
  const syncLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current, canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!host || !canvas || !gl) { setFallback(true); return; }

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (gl.deleteShader(s), null);
    };
    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG), prog = vs && fs ? gl.createProgram() : null;
    if (!prog || !vs || !fs) { setFallback(true); return; }
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setFallback(true); return; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes"), uTime = gl.getUniformLocation(prog, "uTime");

    canvas.width = 256; canvas.height = 144;
    gl.viewport(0, 0, 256, 144);

    let rafId = 0, lastDraw = 0, lost = false;
    const draw = (now: number) => {
      if (lost) return;
      const r = host.getBoundingClientRect();
      gl.uniform2f(uRes, Math.max(1, r.width), Math.max(1, r.height));
      gl.uniform1f(uTime, now * 0.001);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const tick = (now: number) => {
      rafId = 0;
      const { suspended: s, reducedMotion: rm, inView: v } = stateRef.current;
      if (s || rm || !v || document.hidden || lost) return;
      if (now - lastDraw >= 33.3) { lastDraw = now; draw(now); }
      rafId = requestAnimationFrame(tick);
    };
    const syncLoop = () => {
      const { suspended: s, reducedMotion: rm, inView: v } = stateRef.current;
      if (s || rm || !v || document.hidden || lost) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (rm && !lost) draw(0);
      } else if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([e]) => { stateRef.current.inView = Boolean(e?.isIntersecting); syncLoop(); }, { threshold: 0.01 });
    io.observe(host);
    const onLoss = (e: Event) => { e.preventDefault(); lost = true; if (rafId) cancelAnimationFrame(rafId); setFallback(true); };
    canvas.addEventListener("webglcontextlost", onLoss);
    document.addEventListener("visibilitychange", syncLoop);
    syncLoopRef.current = syncLoop;
    draw(performance.now());
    syncLoop();

    return () => {
      syncLoopRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      io.disconnect(); document.removeEventListener("visibilitychange", syncLoop); canvas.removeEventListener("webglcontextlost", onLoss);
      gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
    };
  }, []);

  useEffect(() => { syncLoopRef.current?.(); }, [suspended, reducedMotion]);

  return (
    <div ref={hostRef} aria-hidden="true" className="optical-silk-bg pointer-events-none relative h-full w-full overflow-hidden">
      {fallback ? (
        <div className="h-full w-full" style={{ background: "radial-gradient(68% 58% at 50% 42%, rgba(91,134,255,0.22) 0%, rgba(56,98,234,0.1) 46%, rgba(7,7,6,0) 80%)" }} />
      ) : (
        <canvas ref={canvasRef} className="block h-full w-full" />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%]" style={{ background: "linear-gradient(to bottom, rgba(7,7,6,0) 0%, rgba(7,7,6,0.72) 56%, #070706 100%)" }} />
    </div>
  );
}
