Borderless Variable Weight Wave typography (React only; zero external CSS): animates per-letter `"wght"` (260->880), luminance, and lift (0->-2.5px) via 2nd-order springs on hover and click ripples.

## 0. Setup
Inspect stack, loaded variable sans-serif fonts & `wght` range, reduced-motion hooks. Confirm font family (Google Sans Flex / Inter Variable), display word/size, and theme adaptation.

## 1. Visuals & Tokens
- **Element**: borderless `<button type="button">` (`px-3 py-2 rounded-[12px] text-[48px] leading-none tracking-[-0.03em]`), single `aria-label` for full word, `aria-hidden` on per-letter container.
- **Tones** (`color-mix(in srgb)`): L `--wave-rest:#737373` -> `--wave-peak:#141414`; D `--wave-rest:#8C8C8C` -> `--wave-peak:#FAFAFA`.
- **Imperative styles**: omit `fontVariationSettings`, `fontWeight`, `color`, `transform` from JSX; init in `useLayoutEffect` and update char refs (`"wght" 260..880`, `translate(0,-2.5px*intensity)`).

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU): per-char k=220, c=2*sqrt(220)*0.78, settles <0.002 & <0.01. Pause on `document.hidden`/`visibilitychange`.
- **Glyph-center mapping**: measure each char center via `getBoundingClientRect()` and piecewise-linearly interpolate pointer X between adjacent centers (clamped [0, len-1], fallback to button rect if zero width).
- **Hover & ripples**: non-touch hover uses Gaussian `exp(-d^2/(2*1.15^2))`. Click/tap launches up to 4 ripples (speed 7.5 letters/s, sigma 0.85, 760ms, envelope `(1-p)^0.75`); Enter/Space (`e.detail===0`) sweeps from -0.5.
- **Reduced motion**: clears transient state and renders static mid-weight `round((min+max)*0.45)` in `--wave-peak`.

## 3. Verify
Hover centers weight/brightness over narrow glyphs like "i"; click ripples outward from that glyph; Enter/Space sweeps L->R; hidden tabs pause cleanly.
