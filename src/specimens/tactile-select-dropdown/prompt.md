Build a Tactile Select Dropdown (`react` only; no CSS/icons): `38px` trigger whose width springs to fit each option (`Auto`/`Fast`/`Thinking`/`Pro Max`), with a `216px` floating listbox, continuous sliding highlight bar, and animated check.

0. Setup
- Inspect stack (framework, CSS, select primitives, reduced-motion); confirm default 4 options vs custom list, and adaptive width spring (recommended) vs fixed width.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Trigger (`h-[38px] rounded-[12px] px-3.5 text-[13px] font-medium`): Light `#FFF`+`ring-black/[0.08]`(`0.14` open/hover)+shadow; Dark flat `#222222`(hover `#292929`, open `#2A2A2A`, no ring/shadow). `14px` glyph, directional label (`±5px→0`, `170ms`), `13px` chevron (`rotate-180`, `240ms`).
- Listbox (`w-[216px] rounded-[14px] p-1.5`, `top:44px`, `origin:top center`): Light `#FFF`+`ring-black/[0.06]`+`0 10px 28px -6px rgba(0,0,0,0.1)`; Dark flat `#202020`.
- Highlight (`h-[34px] rounded-[9px]`, `black/[0.055]`/`white/[0.085]`): `translate(0px, idx*36px)` (`200ms cubic-bezier(0.22,1,0.36,1)`). Selected row shows `12px` check (`scale 0.5→1`, `180ms`) + `11px` hint.

2. Physics & Behavior (demand rAF `dt<=32ms`, 0% idle)
- Hidden width probes; re-measure on `fonts.ready` & `ResizeObserver` (`width>0`).
- Springs: width (`k=420,ζ=0.80`), menu `menuP` (`k=500,ζ=0.80` → anchor `-58p`, opacity `0..1`, drop `(1-p)*-7px`, scale `0.94+0.06p`), recoil (`k=540,ζ=0.68`, pulse `scale=0.96,vScale=-1.1`). Set `"none"` at identity.
- A11y: `combobox` (`aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`), `listbox`/`option` (`aria-selected`), Arrows/`Home`/`End`/`Enter`/`Space`/`Escape`/`Tab`, type-ahead, outside-click dismiss, `aria-live="polite"`, snaps on reduced motion.

3. Verify
- Trigger width springs per option; menu unfolds & chevron rotates; highlight glides; check pops on select; Light & Dark clean at 0% idle CPU.
