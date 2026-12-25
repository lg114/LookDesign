Build a flat, borderless iOS-style Elastic Volume Slider w/ volume-conserving overscroll stretch, spring rebound, split-contrast `clip-path`, and 4-tier animated speaker SVG + tabular readout. Imports: `react`; no external CSS/icons.

## 0. Setup
- Inspect stack (framework, styling, sliders, reduced-motion). Confirm: L/D tokens, controlled vs `defaultValue` + `showValue`, Full (overscroll, wave springs, `ref`) vs Lite (~140L).

## 1. Visuals & Tokens
- Capsule (`role="slider"`, `236×54 max-w-full r=18 overflow-hidden`, `touchAction:"none"`, no borders/shadows):
  - L: track `#EBEBEB`, fill `#141414`, base `#666666`, inv `#FFFFFF`.
  - D: track `#1F1F1F`, fill `#F2F2F2`, base `#A3A3A3`, inv `#141414`.
- Fill (`origin-left`, `scaleX(fill)`). Dual-layer contrast (no `mix-blend-mode`): `20×20` speaker + `13px` tabular readout rendered twice; inv layer clipped `clip-path: inset(0 (100-pct)% 0 0)`.
- 4-tier speaker (`0%` mute `×`, `1-33%` 1 arc, `34-66%` 2, `67-100%` 3): cone + arcs (`r=3.6, 6.9, 10.2`), spring opacity, scale `0.7->1`, X-slide `-1.2/-1.6/-2.0px->0`.

## 2. Physics & Behavior
- Single rAF (`dt<=32ms`, 0% CPU rest, `useLayoutEffect`, 2D transforms, `ResizeObserver` `>0` guard):
  - Fill `k=740 ζ=0.92` drag, `360/0.84` tap/key; Overscroll `pull=(1-exp(-over*2.2))*9px`, opposite-edge origin, `sx=clamp(1+stretch/w,0.97,1.05)`, `sy=1/sx^0.42`, icon nudge `clamp(stretch*dir*0.16,-1.5,1.5)px`, rebound `520/0.72`; Tier pop kicks icon `460/0.54`; waves `390/0.70`.
- Keys/A11y: `Arrow*` (`Shift`×5), `PageUp/Down`×10, `Home/End`, `M` mute, edge kick `+95`, `aria-value*`, `prefers-reduced-motion` snaps w/o stretch. `ref`: `setValue`, `setStretch`, `releaseStretch`, `reset`.

## 3. Verify
- Drag scrubs w/ split contrast; overscroll stretches & compresses then rebounds; `0/34/67%` pop arcs (L/D).
