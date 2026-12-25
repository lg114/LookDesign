Build a Magnetic Split Pane (`react`, `lucide-react`; no external CSS): two rounded panes flanking a `12px` splitter with a `50%` magnetic detent and edge-collapse hysteresis into clickable `30px` icon rails.

0. Setup
- Inspect stack (framework, Tailwind, dual-pane layout, persisted state); summarize briefly.
- Ask: (a) generic `leftPane`/`rightPane` slots (Recommended) vs wrap existing view; (b) persist ratio/collapsed state in `localStorage`.

1. Visuals & Tokens
- Outer (`274×168`, `max-w-full`, `ResizeObserver` `<=0` guard): two `rounded-[14px]` flat panes — Left `#F3F3F3`/`#1E1E1E`, Right `#F5F5F5`/`#1B1B1B`.
- Imperative widths from `avail = containerW - 12`: content crossfades/scales (`0.95→1`) across `44..74px` while a `30px` rail button (`#EBEBEB→#E0E0E0` Light, `#242424→#2D2D2D` Dark, `PanelLeftOpen`/`PanelRightOpen` `14px`) fades in inversely.
- Center `12px` separator (`cursor-col-resize`, `touch-none`): `3×28` pill — idle `#C8C8C8`/`#424242`, hover `#737373`/`#9E9E9E`, drag `#525252`/`#D4D4D4`, `50%` lock `#141414`/`#FAFAFA`.

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, `useLayoutEffect` init): split ratio (`k=380 c=28`), handle `scaleY` (`k=420 c=24`).
- Pointer capture:
  - Center band (`|raw-0.5|<=0.044`): locks `0.50` with `0.14×` micro-give, pops `scaleY→1.34` (`vel +4.6`).
  - Edge hysteresis: `<0.21` collapses left to `30px` (re-opens `>0.265`); `>0.79` collapses right (`<0.735`), `snapPulse` `vel +4.2`.
  - Double-click resets `50/50`; clicking rail restores `lastOpenRatio`.
- `role="separator"` (`vertical`, `aria-valuenow/min/max`): `ArrowLeft/Right` ±10% or collapse/expand, `Enter`/`Home` centers; `sr-only role="status"`; `prefers-reduced-motion` snaps; `ref` (`setSplit`, `reset`).

3. Verify
- Catches at `50%`; past edges collapses into `30px` rail with zero clipped text; clicking rail or double-clicking springs open in Light/Dark.
