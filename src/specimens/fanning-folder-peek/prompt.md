Build a Fanning Folder Peek (`react` only; zero external CSS/icons): matte minimalist `156×112px` folder with 3 nestled document sheets peeking at rest; hovering leans the front flap forward while the sheets fan upward with staggered spring overshoot, sweeping lifts each aimed sheet, and clicking pulls it cleanly to crisp native `1.0×` scale while the background dissolves into a single clean out-of-focus silhouette.

0. Setup
- Inspect stack (framework, Tailwind/CSS, card data, reduced-motion); confirm custom `label` + 3 `cards` vs defaults (`Library`: `01 Motion`, `02 Type`, `03 Grid`) and pull-out inspect state (recommended) vs direct click navigation.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Folder (`156×112px`, `mt-[20px]` so fanned arc stays centered in 4:3):
  - Backplate (`z-0`, curved SVG tab shoulder + subtle inner pocket gradient): Light `#DCDCDC stroke-black/[0.06]`; Dark flat `#1F1F1F`. Dissolves to `opacity: 0` on pull so zero double-layer banding appears behind the blurred flap.
  - Front flap (`z-20`, bottom-hinged dynamic 2D trapezoid SVG: top drops `+9.5px` & flares `±4.5px` with `open`): Light `#EAEAEA` + soft shadow + `white/80` top crease; Dark flat `#272727` + `#333333` top crease. Quiet bottom row (`11.5px` label, `10.5px` count) fades to `opacity: 0` when pulled so zero blurry text competes behind the card.
- 3 Document sheets rendered at native `132×98px rounded-[13px] p-[12px]` (scaled down when tucked/fanned so pulled `1.0×` stays pixel-sharp, `z-10..15` → `z-30` pulled): Light `#FFF/#FAFAFA` + `ring-black/[0.07..0.08]` + elevated pulled shadow; Dark flat `#2C2C2C/#323232` → `#2E2E2E` pulled (zero ring). Micro-art (`Motion` damped curve + axis dot, `Type` baseline `Aa`, `Grid` bento), `01/02/03` index swapping to quiet `×` when pulled, `13.5px` title, and `10px` mono spec revealed on pull (`pullP 0.30→1`).

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): `open` (`310/0.70`), `pull` (`340/0.78`), folder recede (`340/0.82` → closes flap `open=0`, `y:+30, s:0.84, frontOp:0.22, blur:2.4px`), fast dissolve (`520/0.94` → `backOp:0` & tucked sibling `op:0`), staggered cards (`[360/0.70, 330/0.68, 305/0.70]`).
- Poses: rest `(-17,2,-4.5°,s:.69)/(0,-2,0°,s:.72)/(17,2,4.5°,s:.69)`; fanned `(-48,-34,-12°,s:.76)/(0,-45,0°,s:.78)/(48,-34,12°,s:.76)`; hovered lifts `-14px`, straightens `rot*0.42`, scales `0.85`, neighbors step `±6px/+3px`; pulled centers `(0,-22,0°,s:1.0)`.
- `90ms` leave grace timer prevents flicker crossing gaps; touch tap 1 fans, tap 2 pulls, outside/folder tap closes; keyboard `ArrowLeft`/`Right`, `Enter`/`Space`, `Escape`; `sr-only role="status"`; reduced motion snaps.

3. Verify
- Quiet peeking silhouette at rest; flap flares forward with staggered fan on hover; sweeping lifts each card; clicking pulls out crisp `1.0×` card over one clean blurred silhouette with zero bleed-through or blurry text; Light & Dark clean at 0% idle CPU.
