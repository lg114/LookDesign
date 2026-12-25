Build a clean, production-grade Tactile Select Dropdown component (a custom replacement for native `<select>`): an anchored `38px` trigger capsule whose width springs smoothly to fit each selected label (`Auto`, `Fast`, `Thinking`, `Pro Max`), paired with a floating popover menu (`216px`) featuring one continuous sliding highlight bar across rows, subtle option subtitles, and an animated selection checkmark. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing form controls/select primitives, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the 4 default model-selector options (`Auto`, `Fast`, `Thinking`, `Pro Max`) or wire to my form's custom option list, and (b) whether the trigger should morph width smoothly per label or stay fixed full-width inside a form grid. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Trigger capsule (`h-[38px] rounded-[12px] px-3.5 text-[13px] font-medium`): L2 surface (`bg-[#202020] ring-1 ring-white/[0.07]` dark zero shadow / `bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]` light). Contains a `14x14px` option glyph, a directionally sliding label (`±5px -> 0px`, `170ms cubic-bezier(0.22, 1, 0.36, 1)`), and a `13x13px` chevron that rotates `180deg` when open.
- Floating listbox (`w-[216px] rounded-[14px] p-1.5`, anchored `6px` beneath trigger with `transformOrigin: "top center"`): L3 surface (`bg-[#1E1E1E] ring-1 ring-white/[0.08]` dark zero shadow / `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.1)]` light).
- Continuous sliding active row highlight: `h-[34px] rounded-[9px] bg-white/[0.085]` dark / `bg-black/[0.055]` light moving smoothly via `translate(0px, highlightIdx * 36px)` (`200ms cubic-bezier(0.22, 1, 0.36, 1)`). Selected option displays a crisp `12x12px` checkmark scaling `0.5 -> 1`.

2. Interruptible 2nd-Order Spring Engine (stops at 0% CPU when settled)
- Invisible probes measure each option's exact trigger width (re-measuring on `document.fonts.ready` and `ResizeObserver`, ignoring `<= 0` under `display: none`).
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - Trigger width spring (`k=420, zeta=0.80`) smoothly expanding/contracting the capsule on selection changes.
  - Popover visibility spring `menuP` (`k=500, zeta=0.80`) animating `opacity 0 -> 1`, `translateY(-7px -> 0px)`, and `scale(0.94 -> 1)`.
  - Tactile trigger recoil spring (`k=540, zeta=0.68`) firing a crisp `0.96 -> 1` press confirmation on toggle and selection.
- Pure 2D transforms only (`"none"` when settled at identity).

3. Interaction, Keyboard Navigation, Accessibility & Reduced Motion
- Full keyboard support on the trigger: `Enter` / `Space` / `ArrowDown` / `ArrowUp` opens or confirms, `ArrowDown` / `ArrowUp` / `Home` / `End` glides the row highlight, single-character type-ahead jumps to matching options (`a`, `f`, `t`, `p`), and `Escape` / `Tab` / outside click dismisses cleanly.
- Exposes `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `role="listbox"`, `role="option"`, `aria-selected`, polite `sr-only role="status" aria-live="polite"` announcements, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- At rest it renders cleanly as a single compact select pill; clicking springs the popover open below the trigger and rotates the chevron; hovering or arrowing glides one continuous highlight bar across rows; selecting an option pops the checkmark, closes cleanly, and smoothly springs the trigger's width to fit the new label.
