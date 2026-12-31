Build a Tear-Off Ticket (`react` + `lucide-react` `ArrowDown`/`Check`; no CSS): flat pass where pulling the stub down/up unzips 8 stitches into a hinged V-wedge (`0→22deg`), tumbling free under gravity while the main pass springs centered into `"Checked in"`.

0. Setup
- Inspect stack (framework, CSS, icons, check-in data, reduced-motion); confirm copy (`eyebrow`/`title`/`meta`/`tearLabel`/`checkedInLabel`) & `onCheckIn`, and click-to-reset (`allowReset=true`) vs permanent.

1. Visuals & Tokens (flat borderless/shadowless, 2D transforms, CSS mask notches)
- Stage `252×114px` with `ResizeObserver` (`width>0`) scale `0.72..1`.
- Main (`178×114px`, `rounded-l-[14px] rounded-r-[4px]`): Light `#F2F2F2→#ECECEC`; Dark `#212121→#242424`. Transparent `7px` right notches via `radial-gradient` `mask-image` (`mask-composite:intersect`). Text `#141414`/`#FAFAFA`, meta `#666`/`#8C8C8C`, confirmed `#16A34A`/`#4ADE80`.
- Stub (`74×114px`, `rounded-l-[4px] rounded-r-[14px]`, `touchAction:none`): Light `#E7E7E7`(hover `#DCDCDC`); Dark `#292929`(hover `#313131`); matching left `7px` notches.
- 8 stitches (`1.5×5.5px`): idle `#C8C8C8`/`#454545`, pre-rip `#737373`/`#7A7A7A` (`scaleX(1.35)`), snapped `opacity:0, scaleY(0.2)`.

2. Physics & Behavior (demand rAF `dt<=32ms`, `useLayoutEffect` init, 0% idle)
- Pull down (`origin 0% 100%`) or up (`0% 0%`) over `68px` (`+0.35×` dx), dynamically flipping direction before `22%` peel so hand wobble never locks out upward tearing; arrow smoothly flips `180°` on lower-half hover/drag. V-wedge `stubX=9.5t, stubY=±11t, stubRot=±22t deg`. Main leans `mainY=±4.2t, mainRot=∓1.4t`; each stitch kicks `mainVy±18, mainVRot∓4.5`.
- Early release springs flush (`PEEL_K=360,ζ=0.74`). Rip (`progress>=1` or `peel+velP*0.095>=0.88`) launches stub (`g=720px/s²`, spin, fade `-2.5/s`); main recoils (`vx=-60,vy=∓95,vRot=±18`) and springs (`MAIN_K=270,ζ=0.74`) to `x=37px`.
- Click top/bottom half (or Enter/Space) auto-peels down/up `390ms` (`k=52,c=11`) then rips. Sibling `<button>`s for stub & reset, focus handoff, `aria-live="polite"`, snaps on reduced motion.

3. Verify
- Dragging down/up peels hinged V-wedge snapping stitches; rip drops stub & centers pass; click auto-unzips; notches clean in Light & Dark.
