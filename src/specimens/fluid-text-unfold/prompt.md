Build a boxless Fluid Text Unfold (`react` + `lucide-react` `ChevronDown`, zero external CSS): 2nd-order spring height expansion, two-layer CSS `mask-image` alpha fade (surface-agnostic), and a bottom-right `"more / less"` toggle riding the expanding edge.

0. Setup
- Inspect stack (framework, styling, typography scale, reduced-motion); confirm generic `text` + `collapsedLines` (`2`) vs existing summary block and whole-paragraph click vs button-only before editing.

1. Visuals & Tokens
- Boxless `w-[258px] max-w-full`. Copy: `13.5px leading-[22px] -0.012em select-text`, `#DEDEDE` dark / `#333333` light + inline trailing `w-[56px]` spacer preventing `"less"` overlap.
- Live metrics: `collapsedH = collapsedLines * lineH` (`getComputedStyle(p).lineHeight`, fallback `fontSize*1.6`/`22`), `expandedH = scrollHeight`, synced by `ResizeObserver` (ignoring `w<=0`).
- Inner wrapper two-layer `mask-image` (`+ -webkit-`, toggle sits outside): top opaque `100% calc(100% - lineH)`, bottom `lineH` fades before `"more"` (`shift=veil*lineH*4.91`, `fadeStart=shift-lineH*4.36`, `fadeEnd=shift-lineH*2.64`, `mistAlpha=clamp(1-sin(hProg*PI)*0.55,0.45,1)`); clears to `"none"` when settled expanded.
- Riding toggle (`absolute right-0 bottom-0 h-[22px]`): `12.5px` medium (`#FAFAFA`/`#141414`), `11.5px` `ChevronDown` (`#9E9E9E`/`#666`) rotating `0→180deg`.

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), no static `will-change`, init in `useLayoutEffect`.
- Springs: height `k=240, c=25`; veil/chevron `k=280, c=26`.
- A11y: ignore click when `window.getSelection()?.toString()` is non-empty; controlled/uncontrolled `expanded`; `aria-expanded` + `aria-controls` (`useId()`); `sr-only role="status" aria-live="polite"`; snaps on `prefers-reduced-motion: reduce`.

3. Verify
- Blends on any surface with zero curtain seam; click springs height open while sweeping mask rightward and riding `"more"→"less"` cleanly at 0% idle CPU.
