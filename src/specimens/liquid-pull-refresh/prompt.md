Build a Liquid Pull Refresh (`react` only; no SVG blur filters or external CSS): analytical C¹ SVG teardrop stretches from the rim, snaps at threshold with a recoiling stub and jelly droplet, spins, draws a check, and springs back.

0. Setup
- Inspect stack (framework, Tailwind, feed container, async refresh, reduced-motion); summarize briefly.
- Ask: (a) monochrome vs theme tokens; (b) async `onRefresh()` Promise (Recommended) vs fixed `980ms`; (c) snap threshold (default `66px`).

1. Visuals & Tokens
- Viewport (`rounded-[20px]`, `overflow-hidden`, `touchAction: "none"`, flat): Light `#F3F3F3` (rows `#FFFFFF`, avatar `#EAEAEA`, bars `#D4D4D4`/`#E6E6E6`), Dark `#222222` (rows `#2B2B2B`, `#383838`, `#474747`/`#363636`). Stable `key={idx}` transitions widths (`300ms`).
- SVG (`0 0 240 96`, `xMidYMin meet`): fill `#141414`/`#FAFAFA`; inner stroke `#FFFFFF`/`#141414`.
  - Teardrop: 5-segment cubic Bézier + arc (`rx=13.8-2.1t`, `ry=13.8+2t`, `topHalfW=42-20t`, `neckHalfW=max(1.5, 12.5*(1-t)^1.38)`).
  - Droplet (`r=13.5`): arc (`r=6.2`, `sw=1.95`) + check (`M -4.2 0.2 L -1.2 3.2 L 4.5 -2.8`, len `15.5`, draws `210ms` `easeOutCubic`). Init attrs in `useLayoutEffect`.

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `translate`): feed/dropY (`k=300 ζ=0.78`), drop scale/squash (`k=440 ζ=0.54`), stub recoil (`k=540 ζ=0.44`).
- Pull: `resisted = (rawDy*108)/(rawDy+92)`; arc grows `14%→76%`.
- Detach (`>=66px`): neck snaps (`recoilY=16, v=-190`; `dropScaleVel=5.4`; `dropSquash=0.22, v=-6.5`).
- Refresh: feed holds `58px`, droplet `y=29px` spinning `430°/s` with breathing arc; awaits `onRefresh()` + `minRefreshMs`.
- Done→Idle: check draws (`dropScaleVel=4.2`), holds `460ms`, collapses to `0`.
- Tap (`<6px`) or `Enter`/`Space` runs `560ms` guided pull; `role="button"`, `aria-busy`, manual-only `sr-only role="status"`; `prefers-reduced-motion` snaps.

3. Verify
- Pull stretches sharp teardrop snapping past `66px`; below `66px` retracts; past `66px` spins, draws check, updates rows, settles at 0% CPU in Light/Dark.
