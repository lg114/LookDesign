Build a Fanning Folder Peek (`react` only; zero external CSS/icons): matte minimalist `154×114px` folder with 3 nestled document cards peeking at rest; hovering leans the front flap forward while the cards fan upward with staggered spring overshoot, sweeping lifts each aimed card, and clicking pulls it cleanly out in front while the folder recedes.

0. Setup
- Inspect stack (framework, Tailwind/CSS, card data, reduced-motion); confirm custom `label` + 3 `cards` vs defaults (`Library`: `Motion`, `Type`, `Grid`) and pull-out inspect state (recommended) vs direct click navigation.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Folder (`154×114px`, offset `mt-[22px]` so fanned arc stays centered in 4:3):
  - Backplate (`z-0`, curved SVG tab shoulder): Light `#DCDCDC stroke-black/[0.06]`; Dark flat `#202020` (no stroke/ring/shadow).
  - Front flap (`z-20`, bottom-hinged dynamic 2D trapezoid SVG synced to the same recede spring as backplate: top drops `+9.5px` & flares `±4.5px` with `open`): Light `#EAEAEA` + soft drop shadow + `white/80` top crease; Dark flat `#272727` + `#333333` top crease. Quiet bottom row: `11.5px` label left, `10.5px` count right.
- 3 Document cards (`94×74px rounded-[10px] p-[9px]`, sandwiched `z-10..15`, elevated `z-30` when pulled): Light `#FFFFFF/#FAFAFA` + `ring-black/[0.07..0.08]` + soft shadow (`0 14px 30px -8px rgba(0,0,0,0.16)` pulled); Dark flat `#2C2C2C/#323232` → `#363636` pulled (zero ring/shadow). Minimal artwork (`Motion` spring curve, `Type` `Aa`, `Grid` bento) + `11px` title + `8.5px` mono spec revealed only when pulled (`pullP 0.35→1`).

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): `open` (`310/0.70`), `pull` (`340/0.78`), folder recede (`340/0.80` → closes flap `open=0`, `y:+22, s:0.88, op:0.26, blur:3.2px`, dims flap label `0.35`), sibling fade (`480/0.92` → `op:0` so tucked cards never bleed through), staggered cards (`[360/0.70, 330/0.68, 305/0.70]`).
- Poses: rest `(-16,4,-4.5°)/(0,0,0°)/(16,4,4.5°)`; fanned `(-46,-33,-12°)/(0,-44,0°)/(46,-33,12°)`; hovered card lifts `-14px`, straightens `rot*0.45`, scales `1.08`, neighbors step `±6px/+3px`; pulled card centers `(0,-22,0°,s:1.38)` at `z-30` over the clean out-of-focus folder silhouette.
- `90ms` leave grace timer prevents flicker crossing card gaps; touch tap 1 fans, tap 2 pulls, outside tap closes; keyboard `ArrowLeft`/`Right` cycles cards, `Enter`/`Space` pulls, `Escape` tucks; `sr-only role="status"`; reduced motion snaps.

3. Verify
- Quiet peeking silhouette at rest; flap flares forward with staggered card fan on hover; sweeping smoothly lifts each card; click pulls out cleanly over receding folder; Light & Dark flat clean at 0% idle CPU.
