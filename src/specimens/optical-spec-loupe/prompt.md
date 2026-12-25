Build an Optical Spec Loupe (`react` only; no CSS/icons): centered typography revealing a `108px` glass magnifier (`1.72×`/click `2.4×`) with 1:1 projection, measured guides, width bracket, and HUD pill.

0. Setup
- Inspect stack (framework, Tailwind/CSS, fonts, reduced-motion helper); confirm copy (`"Typography"`+caption) and click zoom `1.72×↔2.4×` (recommended) vs pin.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Stage: word (`36px` sm:`38px`, `leading-[1.08]`, `font-medium`, `tracking-[-0.036em]`, `#141414`/`#FAFAFA`) + caption (`12px/1.4`, `#6E6E6E`/`#8A8A8A`; `#525252`/`#A3A3A3` in lens).
- Lens (`108px` circle): Light `#FFF`+`ring-black/[0.14]`+`0 14px 30px -8px rgba(0,0,0,0.18)`; Dark `#191919`+`ring-white/[0.2]` (no shadow). Specular gradient, rim, 4×`4px` ticks, gapped crosshair (`#E11D48`/`#FB7185`, `3–9px`).
- Blueprint: `8px` grid (`black/[0.045]`/`white/[0.055]`), dashed `CAP` (`#2563EB`/`#60A5FA`), `x-H` (`#0284C7`/`#38BDF8`), solid `BASE` (`#E11D48`/`#FB7185`), dashed `DESC`, sub-baseline, glyph slots, active box + bracket (`capY-6.5px`).
- HUD (`20px` pill, `9.5px` mono `tabular-nums`, `#141414`/`#FAFAFA` light, `#262626`+`ring-white/[0.12]` dark): flips above when `ly+84>height`.

2. Physics & Behavior
- `baselineY` via `align-baseline` strut; `capY`/`xHeightY`/`descenderY` via Canvas `measureText("T"/"x"/"y")`; glyph boxes via `Range`. Re-measure on `ResizeObserver` (`>0`) & `fonts.ready`.
- Project `translate(R-lx*M, R-ly*M) scale(M)` (`origin 0 0`); lens scale `0.48+0.52*open`.
- Demand rAF (`dt<=32ms`, 0% idle): open `k=360/ζ=0.78`, XY `k=520/ζ=0.86`, zoom `k=340/ζ=0.80`; reduced motion snaps.
- Hover+click zoom; `touch-none` drag+tap; `role="application"`, Arrows (`14`/`28px`), `Space`/`Enter`, `Escape`, `aria-live="polite"`.

3. Verify
- Zero guide drift; accurate live bracket/HUD; smooth `1.7×↔2.4×` zoom; 0% idle CPU; Light & Dark clean.
