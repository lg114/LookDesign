Build a borderless, pure-flat dark Redacted Ink Reveal typography component (API key redaction, sensitive logs, and spoiler protection feel) where classified tokens inside a sentence are sealed under matte dark ink bars textured with a zero-cost inline SVG micro-grain pattern: hovering or clicking any redacted bar wipes it smoothly away along the pointer's entry direction (left-to-right or right-to-left) via a 2nd-order spring clip-path while a crisp 1.5px pure-white leading wiper hairline rides the boundary and the secret text beneath sharpens from blur(2.4px) to razor-clear #FAFAFA. Includes a compact "Reveal all / Redact all" toggle pill and Escape-to-reseal support. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing secret/API-key display or spoiler components, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to expose a reusable inline <RedactedSpan secret="..." /> primitive or a full sentence/card wrapper with a master toggle, and (b) whether clicking a revealed secret should keep it pinned open or copy it to the clipboard. Wait for my go-ahead.

1. Pure-Flat Redaction Ink Bars, Micro-Grain Pattern & Leading Wiper Edge (zero borders)
- Sentence typography (15px leading-[1.9] font-medium tracking-[-0.015em] text-[#B8B8B8]):
  - Each redacted token sits inside an inline-flex rounded-[6px] housing (bg-[#1E1E1E], px-[7px] py-[1px], mx-[3px], overflow-hidden):
    - Secret text underneath (#FAFAFA, font-mono 13px for tokens like "sk_live_9x4K", semibold for dates like "Oct 18") sharpens smoothly from blur(2.4px) / opacity 0.15 -> blur(0px) / opacity 1 as reveal progresses 0 -> 1.
    - Overlay redaction bar (bg-[#2D2D2D] rounded-[6px]) textured with a lightweight shared <pattern width="8" height="8"> of subtle matte dark circles (#474747–#636363) at 55% opacity.
    - Crisp 1.5px pure-white leading wiper hairline (bg-[#FAFAFA]) tracks the exact clip boundary (left = fromLeft ? reveal*100% : (1-reveal)*100%) with sinusoidal fade sin(reveal * PI) so it appears strictly during the wipe sweep.
- Below the sentence: a single pure-flat pill button (h-[27px] rounded-full bg-[#1E1E1E] hover #282828, Eye / EyeOff icon) toggles "Reveal all" <-> "Redact all".

2. Entry-Direction-Aware 2nd-Order Spring Clip-Path & Accessibility
- Single demand-driven rAF loop drives each redacted field's reveal progress 0..1 with a 2nd-order damped spring (k=210, c=23; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative clipPath, filter, and opacity synchronously inside useLayoutEffect with zero JSX inline style conflicts.
- Direction detection: compare pointer clientX against the token button's horizontal midpoint on pointerenter/leave/click — entering from the left sets clip-path inset(0 0 0 reveal% round 6px) (left->right wipe), entering from the right sets inset(0 reveal% 0 0 round 6px) (right->left wipe).
- Dual hover + click: mouse hover previews immediately and re-seals on leave; clicking pins/unpins a field (ideal for touch and keyboard); Escape immediately re-seals all fields; dedicated sr-only role="status" aria-live="polite" announces manual reveal/redact actions; prefers-reduced-motion swaps cleanly via opacity without blur or clip-path motion.

3. Check
- Hovering a redacted bar from the left wipes the ink open left-to-right with a crisp white leading hairline; hovering from the right wipes right-to-left; clicking pins the secret visible; clicking "Reveal all / Redact all" cascades both fields cleanly.
