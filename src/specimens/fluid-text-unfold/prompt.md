Build a borderless, pure-flat dark Fluid Text Unfold editorial typography component that replaces abrupt CSS line-clamp snapping with 2nd-order spring height expansion, a horizontal line-2 fade curtain that sweeps smoothly rightward on unfold, a transit-only bottom ink mist softening newly revealed lines, and a single continuous riding "more / less" button (with a rotating chevron) anchored at the bottom-right baseline that glides smoothly down with the expanding edge without ever colliding with the final word. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card surface background token so the fade gradient matches seamlessly, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to accept arbitrary text + configurable collapsedLines (default 2) or wire it into an existing comment/AI summary card, and (b) whether clicking anywhere on the card should toggle unfold or only the "more / less" button. Wait for my go-ahead.

1. Pure-Flat Editorial Surface, Curtain Veil & Collision-Free Riding Toggle (zero borders)
- Card shell (w-[268px] max-w-full, rounded-[16px], bg-[#1B1B1B], px-[16px] py-[14px]): keep surface tone constant so the fade gradients (#1B1B1B) stay 100% seam-free on hover and at rest.
- Spring-clipped viewport (overflow-hidden, collapsed height = collapsedLines * 21px = 42px, expanded height measured live via textRef.scrollHeight and kept synced with ResizeObserver):
  - Paragraph (13px leading-[21px] tracking-[-0.01em] text-[#D8D8D8]) appends an inline trailing spacer (<span className="inline-block w-[58px]" />) so the riding bottom-right "less" button never overlaps the final word at any width.
  - Line-2 horizontal fade curtain (right-0 bottom-0 h-[22px] w-[124px], linear-gradient(90deg, rgba(27,27,27,0) 0%, #1B1B1B 46%, #1B1B1B 100%)) sweeps rightward (translate3d(veil * 64px, 0, 0)) and fades out (opacity = 1 - veil * 1.45) as the text unfolds.
  - Bottom transit ink mist (inset-x-0 bottom-0 h-[26px], linear-gradient(180deg, rgba(27,27,27,0) 0%, #1B1B1B 92%)) appears only mid-travel (opacity = sin(heightProg * PI) * 0.85) to soften newly revealed lines and vanishes cleanly at rest.
  - Single continuous toggle button (absolute right-0 bottom-0 h-[21px], text-[#FAFAFA], rotating 11.5px ChevronDown 0 -> 180deg) rides smoothly from Line 2 down to the last line while switching "more" <-> "less".

2. Synchronized 2nd-Order Spring Physics & Accessibility
- Single demand-driven rAF loop drives viewport height (k=240, c=25) and curtain/chevron progress veil (k=280, c=26; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative height/transform/opacity inside useLayoutEffect with zero JSX inline style conflicts.
- Keyboard & a11y: toggle button carries aria-expanded and aria-controls linked to the viewport via useId(), dedicated sr-only role="status" aria-live="polite" announces expand/collapse state, text remains selectable (select-text), and prefers-reduced-motion snaps cleanly without spring wobble.

3. Check
- Collapsed state cleanly clips to 2 lines with a seamless right-edge curtain fade into "more"; clicking unfolds the height with a 2nd-order spring while sweeping the curtain rightward, misting newly emerging lines into crisp focus, and riding the toggle down into "less" with zero text overlap.
