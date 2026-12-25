Build a Spring Reorder List (`react` + `lucide-react` `GripVertical`; no DnD libs/CSS): dragging lifts a row via tonal elevation + scale + micro-tilt while siblings part via 2nd-order springs over a slot ghost, landing with inertia.

0. Setup
- Inspect stack (framework, CSS, lists/state); confirm fixed `42px` rows (`6px` gap) vs variable height, and controlled `onReorder` vs internal state.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Container: `w-[262px] max-w-full relative`, height `count*42+(count-1)*6`. Keep items stably mounted (`absolute inset-x-0 top-0 h-[42px]`) mapped via `orderRef` → `targetY=slot*48px`.
- Rows (`rounded-[12px] px-[11px] gap-[9px]`):
  - Light: `#F3F3F3` (hover `#EAEAEA`), lifted `#FFF` + `color-mix` `1px black/[0.06]` ring & `0 6px 18px -4px black/[0.08]` shadow; label `#141414`, tag `#E6E6E6`/`#5C5C5C`, ghost `#E8E8E8`.
  - Dark (flat, no shadow/ring): `#1E1E1E` (hover `#242424`), lifted `#2D2D2D`; label `#F0F0F0`, tag `#272727`/`#9A9A9A`, ghost `#181818`.
- `GripVertical` (`13.5px`, `stroke-2`): opacity `0.48→1.0` with lift; dragged row stays `z-20` until settled.

2. Physics & Behavior
- Demand rAF (`dt<=32ms`, 0% idle; `useLayoutEffect` init, no JSX `transform`):
  - Item: `y (k=420,c=29)`, `scale (k=460,c=27, target 1.032)`, `rotate (k=340,c=24, ±1.35deg via velY*0.0014)`, `lift (k=380,c=28)`.
  - Ghost (`z-0`): `y (k=440,c=30)`, `opacity (k=360,c=28)`.
- Pointer (`setPointerCapture`+`touch-none`): `0.28×` rubber-band past bounds; splice live on `round(y/48)`; release injects `clamp(velY*0.4,-460,460)` into `yVel`.
- A11y: `list`/`listitem`, `ArrowUp`/`ArrowDown` (`scaleVel=1.1`), `aria-live="polite"`; reduced motion snaps.

3. Verify
- Smooth parting on rapid reversals; damped inertia landing; Light & Dark elevation; keyboard reorder; 0% idle CPU.
