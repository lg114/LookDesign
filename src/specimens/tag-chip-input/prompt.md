Build an everyday, minimal, borderless dark Tag / Chip Input component with spring pop-in, FLIP sibling reflow across wrapped lines, duplicate-tag micro-bump, comma/paste batch entry, smooth height animation, and a two-step Backspace deletion guard (1st press arms the trailing chip in soft coral; 2nd press removes it smoothly). Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing tag/multi-select inputs, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the uncontrolled defaults (`["Design", "Motion"]`, `maxTags={6}`) or wire it as a controlled `value` / `onChange` field, and (b) whether to keep the exact dark neutral + soft coral armed tokens (`#1E1E1E` field, `#2E2E2E` chip, `#F87171/16` + `#FCA5A5` armed) or bind to my theme tokens. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Container: `w-[262px] max-w-full min-h-[44px] rounded-[14px] bg-[#1E1E1E]`, hover `bg-[#222222]`, focus `bg-[#222222] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]`. Inner flex wrap (`gap-[6px] px-[8px] py-[8px]`) is observed via `ResizeObserver` so wrapping from 1 row to 2 rows animates `height` smoothly (`200ms ease-out`).
- Chip: `h-[28px] rounded-[8px] pl-[9px] pr-[5px] bg-[#2E2E2E] text-[12.5px] font-medium text-[#EAEAEA]`, paired with a `16x16px` `×` button (`#8A8A8A` -> `#FAFAFA` on `white/10`).
- Armed (first Backspace) state: `bg-[#F87171]/16 text-[#FCA5A5] shadow-[inset_0_0_0_1px_rgba(248,113,113,0.42)]` with a crisp `190ms` `scale(1 -> 1.045 -> 1)` pop.
- Duplicate bump state: `bg-[#343434] text-[#FFFFFF] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.34)]` + brief horizontal wobble (`-3px / +3px / 0px`, `240ms`).
- Input: `h-[28px] min-w-[56px] flex-1 bg-transparent px-[4px] text-[13px] text-[#F2F2F2] placeholder:text-[#6B6B6B]` (blank when populated, `"Add tag…"` only when empty).

2. FLIP Reflow & Exit Ghost Engine (Web Animations API, 2D only)
- Snapshot chip and input positions relative to the container before every add/remove.
- Newly added chips pop in (`opacity: 0 -> 1`, `translate(-5px, 0px) scale(0.84) -> translate(0px, 0px) scale(1)`, `280ms cubic-bezier(0.34, 1.32, 0.64, 1)`).
- Removed chips spawn an absolutely positioned exiting ghost at their exact old box (`ld-chip-exit`: `opacity 1 -> 0, scale 1 -> 0.76`, `190ms cubic-bezier(0.22, 1, 0.36, 1)`) while surviving chips and the `<input>` glide smoothly via 2D `translate(dx, dy) -> translate(0px, 0px)` (`240-250ms cubic-bezier(0.22, 1, 0.36, 1)`). Never use `translate3d` or static `will-change`.

3. Keyboard, Paste, Accessibility & Reduced Motion
- `Enter` or `,` commits the trimmed tag; pasting comma/newline-separated text adds all unique tags up to `maxTags`. Exceeding `maxTags` triggers a gentle horizontal container wobble (`-5px / +4px / -2px / 0px`).
- `Backspace` on an empty input performs a two-step guard: 1st press arms the trailing chip, 2nd press removes it. `ArrowLeft` at caret `0` also arms; `Escape`, typing, or blur disarms cleanly.
- Every remove button exposes `aria-label="Remove <label>"`; polite `sr-only role="status" aria-live="polite"` announces added, armed, removed, duplicate, and limit events. All animations snap instantaneously under `prefers-reduced-motion: reduce`.

4. Check
- Typing `"Layout"` and pressing `Enter` pops the chip in and smoothly grows the container height as the input wraps onto row 2; entering a duplicate bumps the existing chip without duplicating; pressing `Backspace` once highlights the trailing chip in soft coral; pressing `Backspace` again fades it out in place while siblings and the input glide back cleanly.
