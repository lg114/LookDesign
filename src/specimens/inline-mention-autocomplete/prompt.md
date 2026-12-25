Build an Inline `@Mention` Autocomplete (`react` only; no external CSS/icons): sentence composer (`Loop in …`) with a spring-anchored `@` popover, sliding row pill, `24px` avatar chips, and 2-step Backspace delete.

0. Setup
- Inspect stack (framework, Tailwind, user directory/avatars, reduced-motion); summarize briefly.
- Ask: (a) bind user directory vs 5 defaults (Recommended); (b) 2-step Backspace delete (Recommended) vs single-press.

1. Visuals & Tokens
- Composer (`max-w-[308px]`, `min-h-[42px]`, `rounded-[12px]`, `px-3 py-2`, `13.5px`): Light `#F4F4F4` `ring-black/[0.06]` (focus `0.14`), Dark flat `#1F1F1F` (focus `#242424`).
- Chips (`h-[24px]`, `rounded-full`, `12px`, `18px` avatar + name + `15px` `×`): `#FFFFFF`/`#141414` `ring-black/[0.06]` Light, `#2B2B2B`/`#FAFAFA` Dark; armed `#FEE2E2`/`#B91C1C` / `#EF4444/20`/`#FCA5A5`. Enters `220ms cubic-bezier(0.22,1,0.36,1)` (`scale 0.84→1`, `tx -4→0`).
- Popover (`w-[212px]`, `rounded-[13px]`, `p-1`): `#FFFFFF` `ring-black/[0.06]` soft shadow Light, flat `#222222` Dark. Up to 4 rows (`32px`, `2px` gap) over sliding pill (`translate(0, idx*34px)`, `200ms`, `black/[0.055]`/`white/[0.085]`); `20px` avatar + `6.5px` online dot (`#16A34A`/`#4ADE80`, ring `#FFF`/`#202020`) + name + role.

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU settled, 2D `translate`, `ResizeObserver` `<=0` guard): `vis` (`k=490 ζ=0.78`) lifts wrapper `0→-56px`, menu `op 0→1`, `dropY -6→0`, `scale 0.94→1`; anchor `(x,y)` (`k=430 ζ=0.82`) clamps to stage, snaps on open, glides as chips wrap.
- `@` or click empty/`@` filters name/role; `onPointerDown` `preventDefault` keeps focus; `ArrowUp/Down`, `Enter/Tab`, `Escape`, 2-step `Backspace` arm→delete.
- ARIA: `role="combobox"` + `aria-controls={listboxId}`, `aria-expanded`, `aria-autocomplete="list"`, `listbox`/`option`/`aria-selected`, `sr-only role="status"`, `prefers-reduced-motion` snap.

3. Verify
- `@` opens popover under caret; arrows/hover slide pill; select inserts chip; 2-step Backspace arms red then deletes in Light/Dark.
