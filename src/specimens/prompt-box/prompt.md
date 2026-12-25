Borderless Prompt Box capsule (React + `lucide-react` `ArrowUp`/`Square`; zero external CSS): tonal focus lift, `field-sizing: content` auto-grow, IME-safe Enter submit, launch swoosh, Thinking state.

## 0. Setup
Inspect stack, submit/abort hooks, theme tokens. Confirm theme adaptation and binding `onSubmit`/`onStop`/`thinking` vs. local demo timing (recommended).

## 1. Visuals & Tokens
- **Capsule (`<form>`)**: 264px max-w-full `rounded-[24px] py-[8px] pr-[8px] pl-[16px] gap-[8px] items-end overflow-hidden`, flat. Tones (L/D): idle `#F3F3F3`/`#1E1E1E`, ready `#EFEFEF`/`#232323`, focus `#EAEAEA`/`#272727`, busy `#ECECEC`/`#242424`.
- **Textarea**: min-h 30px, max-h 96px, py 5px, w-full, `[field-sizing:content]`, 13px/1.45, `#141414`/`#FAFAFA`, placeholder `#8A8A8A`/`#7D7D7D`.
- **Thinking**: 44% sheen (rgba(255,255,255,0.68)/rgba(255,255,255,0.055), 2.1s); 4 bars (2px, 9/13/11/8px, delays 0/140/280/420ms, 1.05s `cubic-bezier(.45,.05,.55,.95)` `scaleY(.38-1)`); "Thinking..." 12.5px shimmer (`#8A8A8A->#141414` / `#686868->#FAFAFA`, 1.45s).
- **Button (30px circle)**: idle .96 (`#E3E3E3`/`#8A8A8A` D `#292929`/`#757575`); ready 1 hover 1.04 (`#141414`/`#FFF` D `#FAFAFA`/`#141414`); launch .88 (`#DADADA`/`#363636`); thinking (`#E0E0E0->#D5D5D5` D `#2E2E2E->#3A3A3A`), r=13.5 orbit (`dasharray="24 61"`, 1.1s `cubic-bezier(.55,.15,.45,.85)`) over 14% track, `ArrowUp` exits y:-6px scale .65, 10px filled `Square` scales .5->1.

## 2. Physics & Behavior
- **Phases**: submit launches 190ms (ghost `translate(18px,-6px) scale(.95) blur(2px)` 210ms), then thinking (2350ms uncontrolled, or controlled `thinking`). Stop/indicator click cancels and focuses input.
- **IME & A11y**: sr-only label (`useId()`); Enter (no Shift) guards `isComposing || keyCode===229` before `requestSubmit()`; sr-only status; `prefers-reduced-motion` disables keyframes and uses static shimmer color.

## 3. Verify
Capsule lifts tonally on focus; typing enables Send; submit launches into equalizer + sheen + orbital Stop; Stop aborts and focuses textarea.
