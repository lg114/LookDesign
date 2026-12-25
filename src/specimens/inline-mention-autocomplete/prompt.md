Build a clean Notion/Linear-grade Inline `@Mention` Autocomplete component: a quiet inline sentence composer (`Loop in …`) where typing `@` (or clicking the subtle `@` trigger) floats a spring-anchored collaborator popover right beneath the cursor with a continuous sliding highlight row. Picking a collaborator with mouse or keyboard turns the raw `@query` text into a compact inline avatar pill chip (`24px` tall), and pressing `Backspace` on an empty caret performs a two-stage arm-then-delete on the trailing mention chip. Zero external icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing comment/mention inputs, user avatar assets, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind collaborator items to my user directory (`avatarUrl` with initials fallback) or keep the 5 default teammates, and (b) whether to keep the two-stage Backspace arm-to-delete safeguard on mention chips or delete on single Backspace. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Inline composer (`max-w-[308px]`, `min-h-[42px]`, `rounded-[12px]`, `px-3 py-2`): embedded L1 surface (`bg-[#1D1D1D] ring-1 ring-inset ring-white/[0.05]` dark / `bg-[#F4F4F4] ring-1 ring-inset ring-black/[0.06]` light; focus intensifies inset ring to `white/[0.14]` / `black/[0.14]`).
- Inserted mention chips: `24px` tall pill (`rounded-full bg-[#2A2A2A] text-[#FAFAFA]` dark / `bg-[#FFFFFF] ring-1 ring-black/[0.06] text-[#141414]` light) with an `18x18px` circular avatar (`object-cover` with clean initials fallback) + name + subtle `×` dismiss button, entering via crisp spring pop (`scale 0.84 -> 1`, `translate(-4px -> 0px, 0px)`, `220ms cubic-bezier(0.22, 1, 0.36, 1)`). When armed by first Backspace, shifts cleanly into danger-tinted warning state (`bg-[#EF4444]/20 text-[#FCA5A5]` dark / `bg-[#FEE2E2] text-[#B91C1C]` light).
- Floating collaborator menu (`w-[212px] rounded-[13px] p-1`): L3 surface (`bg-[#202020] ring-1 ring-white/[0.07]` dark zero shadow / `bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)]` light). Contains up to 4 rows (`32px` tall, `2px` gap) behind one continuous sliding active highlight pill (`translate(0px, activeIndex * 34px)`, `200ms cubic-bezier(0.22, 1, 0.36, 1)`). Each row renders a `20x20px` avatar (with optional online green dot), name, and right-aligned muted role.

2. Interruptible 2nd-Order Spring Popover Engine (stops at 0% CPU when settled)
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - Menu visibility `vis` (`k=490, zeta=0.78`) animating `opacity 0 -> 1`, `translateY(-6px -> 0px)`, and `scale(0.94 -> 1)`.
  - Caret-following anchor `(x, y)` (`k=430, zeta=0.82`) clamped cleanly within stage bounds, snapping on initial open and gliding smoothly as chips wrap or shift the cursor.
- Pure 2D `translate(x, y)` only; `ResizeObserver` ignores `<= 0` dimensions.

3. Interaction, Keyboard Navigation, Accessibility & Reduced Motion
- Typing `@` opens and live-filters remaining teammates by name or role; clicking the composer when empty or clicking the subtle `@` icon opens the menu immediately for mouse-only use. Clicking a suggestion cancels `pointerdown` (`preventDefault`) so input focus never drops.
- Keyboard: `ArrowDown` / `ArrowUp` glides the active row highlight, `Enter` / `Tab` inserts the highlighted collaborator, `Escape` closes the menu or disarms a highlighted chip, and `Backspace` on an empty input arms then removes the last chip.
- Exposes `role="combobox"`, `aria-expanded`, `role="listbox"`, `role="option"`, `aria-selected`, polite `sr-only role="status" aria-live="polite"` announcements, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- Typing `@` (or clicking the composer) springs open the collaborator popover directly below the cursor; arrow keys or hovering glide the highlight bar smoothly across rows; selecting a person snaps a compact avatar chip into the sentence and moves the cursor forward; pressing Backspace once highlights the last chip red and a second press removes it cleanly.
