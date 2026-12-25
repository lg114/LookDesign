Build a monochrome Hold Like button (`react` + `lucide-react` `ThumbsUp`, zero external CSS): fires `+1` on press down and streams an anti-collision S-curve fountain of floating `"+1"` glyphs while held — zero outer rings.

0. Setup
- Inspect stack (framework, styling, like buttons, reduced-motion); confirm monochrome (`#222/#FAFAFA` dark; `#EFEFEF/#141414` light) vs accent tokens, optional clap cap, and controlled vs uncontrolled `count` before editing.

1. Visuals & Tokens
- Button: `56×56px rounded-full`, `touch-action: none`; `#222` (hover `#2B2B2B`) dark / `#EFEFEF` (hover `#E4E4E4`) light.
- `ThumbsUp` (`20px`, `strokeWidth=1.75`): `#A3A3A3` outline → `#FAFAFA` fill dark; `#666` → `#141414` light.
- Floating `"+1"`: `13–15px` tabular semibold, 3 shades (`#FAFAFA/#E4E4E4/#CCC` dark; `#141414/#404040/#666` light).
- Counter (`mt-3.5 12.5px` tabular): `#8A8A8A→#D4D4D4` dark / `#737373→#333` light; compact `K` `>=1,000`.

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D transforms only, no static `will-change`.
- Cadence: instant `+1` on `pointerdown` (`setPointerCapture`) or non-repeat `Space`/`Enter`; after `210ms`, repeats every `max(95, 162 - step*10)ms` until release/cancel/blur/hidden.
- Springs (`k/zeta`): button `520/0.58` (hold `0.94`, rest `1.0`, clap `0.92, v=3.8`); icon `460/0.50` (clap `s=0.87, v=10.2`, rot `-12°/-16°, v=-58`).
- Fountain (`780ms`, max 12): lanes `[-20,18,-6,24,-14,10,-24,15,2,-11,21]`, rise `-26` to `-92..-113px` (`easeOutCubic`), drift + sine sway + tilt `±8°`. Optics: `0..14%` pop (`s 0.55→1.08, op 0→1, blur 2→0`), `14..58%` (`1.08→1`), `58..100%` dissolve (`op 1→0, s 1→0.88, blur 0→1.5`).
- A11y: `aria-label` uses `announcedCount`, counter `aria-hidden`, single release announcement on `sr-only role="status" aria-live="polite"`; `prefers-reduced-motion: reduce` keeps instant + hold counts without springs/glyphs.

3. Verify
- Tap fires `+1` + one glyph; hold accelerates into non-overlapping S-curve fountain; release stops cleanly at 0% idle CPU.
