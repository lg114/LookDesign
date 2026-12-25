Build a Chapter Scrub Bar (`react` only, zero external CSS): `4px` segmented rail (`3.5px` gaps), per-segment hover swell, morphing circle-to-needle playhead, floating preview pill + caret, magnetic chapter detents, and vertical fine-scrubbing.

0. Setup
- Inspect stack (framework, styling, media controls, reduced-motion); confirm footer Play/Pause+steppers vs bare rail and default 4 chapters (`220s`: `0/52/108/164s`) vs media element wiring before editing.

1. Visuals & Tokens
- Rail: `max-w-[304px]`, `28px` hit target, `3.5px` gaps, `4px` rest → `8.4–9.1px` hover/drag + `2.5px` hovered-segment boost, `rounded-full`. Dark `#262626` track / `#F5F5F5` fill / `white/16` ghost; Light `#E5E5E5` / `#141414` / `black/13`. Gap-aware `timeToTrackPx`/`trackPxToTime`.
- Playhead: `13×13px` circle (`#FFF` ring `2px #141414` dark; `#141414` ring `2px #FFF` light), scales `0→1`; morphs to `4.5×17px` gap-centered needle when snapped.
- Pill (`h-[29px] rounded-full px-2.5`) + `6×6px` caret: flat `#242424` dark; `#FFF ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]` light. Shows `[02..04] Title · MM:SS [Fine]`, `±5px` `160ms` slide; clamps to rail while caret tracks pointer.
- Footer: `22px` Play/Pause (`#222`/`#EFEFEF`), `11px` mono tabular timestamps, `18px` chevrons, `11.5px` title (`±5px` vertical `180ms`).

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D transforms only, no static `will-change`, `ResizeObserver` ignores `w<=0`.
- Springs (`k/zeta`): hover `420/0.78`, drag `480/0.76`, seg `460/0.76`, snap `560/0.72`, pos `540/0.85`, pill `480/0.82`, kick `640/0.54` (`v=13.5`).
- Detents: capture `<=10px`, `0.12x` resistance to `15px` release, commits exact chapter start. Fine scrub: `|dy|>38px` → `0.35x` rate + `Fine` tag.
- A11y: `setPointerCapture`, `role="slider"`, `ArrowLeft/Right` (`±5s`), `Shift+Arrows` (chapter), `Home/End`, `Space`, instant snap on `prefers-reduced-motion: reduce`.

3. Verify
- `4px` segmented rest; smooth segment swell; magnetic needle snap + badge; `0.35x` Fine vertical scrub; playback, keyboard, and 0% idle CPU.
