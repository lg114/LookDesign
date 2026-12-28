Build a borderless Range-Scrub Sparkline (`react` only; zero CSS/icons): monotone cubic spline with a curve-hugging hover probe, split-contrast dimming, press-drag dual-hairline emerald/crimson caliper range, anchor plant ripple, and a gliding footer timestamp pill.

0. Setup
- Inspect stack (framework, CSS, formatters, reduced-motion); confirm custom `data`/`formatValue`/`formatDelta` vs 24-pt `$3,910–$4,820` defaults, and click-drag range compare (recommended) vs hover-only.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Root (`w-[280px] max-w-full`, flat, zero border/shadow): `--sp-ink:#141414/#FAFAFA`, `--sp-up:#16A34A/#34D399`, `--sp-down:#DC2626/#F87171`, `--sp-bg:#FFFFFF/#141414`; `data-curve` sets `--sp-accent`, `data-sign` tints pill (`150ms`).
- Header: `25px font-semibold -0.035em tabular-nums` (`$4,820` rest/hover, signed `+$640` range) + right pill (`11px rounded-full px-[7px] py-[3px]`, `10%/14%` emerald/crimson tint). Subline (`h-[14px] mt-[6px] mb-[8px] 11px #6E6E6E/#8A8A8A tabular-nums`): rest `Past 24 days` / `+$910`; hover `vs Oct 1` / `+$380`; range `$start → $end` / `N days`.
- Chart (`h-[96px]`, `PAD_X=7`, `PAD_Y=11`, `ResizeObserver` `w>0`): base full area (`0.16→0`, op `(1-dm)*0.56`) + base spline (`1.9px`, op `1→0.20`); `<clipPath>` clips active spline (`1.9px`, `currentColor`, op `dm`) + active area (`0.19→0`, op `dm*(0.56→0.96)`) to `[0..probeX]` on hover and `[leftX..rightX]` in range with zero hover-enter wipe or rest seam. Translucent range band (`rx=4`, op `0.055`), top caliper bracket (`M left 5 V 1.5 H right V 5`, `1.35px`, op `0.60`), dashed baseline (`2.5 3`, op `0.14→0.24`), `userSpaceOnUse` vertical-fade hairlines, solid bead (`r=3.75` + `r=8` halo), hollow anchor (`r=3.25` + `r 3.25→11.75` plant ripple), resting end dot (`r=3` + `r=6.5` halo).
- Footer (`h-[18px] mt-[6px]`): quiet 3-tick axis (`10px #9A9A9A/#5E5E5E`, dims to `0.16`) overlaid by gliding clamped date pill (`#F2F2F2/#141414` light, flat `#242424/#FAFAFA` dark).

2. Physics & Behavior
- Fritsch-Carlson monotone cubic Hermite spline (uniform spacing → exact `x(t)=x_i+t*h`); sample cubic Bezier `y(t)` directly for zero bead drift.
- Demand rAF (`dt<=32ms`, 0% idle CPU, imperative DOM readouts): `probeU`/`anchorU`/`pillX` (`520/0.86`), `probeVis`/`refY` (`440/0.82`), `rangeVis` (`460/0.80`), `beadScale` (`560/0.68`, press `1.18`, release `v=-1.6`), `dimMix` (`380/0.86`), `valDisp` (`480/0.92`, smoothly rolls readout back on leave), `pulse` (`260/0.78`).
- `touch-none` + `setPointerCapture`; drag `>=4px` compares left→right; touch tap pins, outside dismisses. `role="application"`, Arrows/`Shift+Arrows`/`Home`/`End`/`Escape`, `sr-only role="status"`; reduced motion snaps.

3. Verify
- Zero bead drift & zero hover-enter clip jump; smooth value roll back on leave; press-drag renders caliper bracket, tinted band, ripple, and gliding range pill in emerald/crimson; keyboard & Light/Dark clean at 0% idle CPU.
