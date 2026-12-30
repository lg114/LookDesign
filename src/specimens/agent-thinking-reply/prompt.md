Build a pure Swiss-minimal boxless Agent Thinking to Reply component (`react` only; zero external CSS/icons): while thinking, only a dead-centered 5-circle stringless Newton impulse loader oscillates silently with physical edge-kiss impacts and a `98ms` momentum wave; once ready, the 4 outer circles physically collapse into the center circle (5 -> 1 object permanence, zero AI sparkle clichés) and unfold horizontally on the exact same baseline into a single concise blur-to-sharp Agent reply.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `replies` (concise one-line strings), `thinkDurationMs` (`2200ms`), `autoRun` (`true`), and `onReplyComplete`.

1. Visuals & Tokens (pure circles + single-line typography, zero sparkles/borders/shadows/subtitles)
- Thinking state (zero text, dead-centered): 5 flat monochrome circles (`r=3.0`, `6px` diameter, `7.4px` pitch, Light `#141414`, Dark `#F2F2F2`; resting `opacity 0.28`, active dot & passing wave `opacity 1.0`).
- Settled reply state (`inline-flex h-[32px] items-center` centered cleanly on canvas): the surviving single `6px` solid center circle (`8px` slot) + `10px` gap + single crisp editorial reply line (`13.5px`, `tracking-[-0.014em]`, `#191919`/`#EBEBEB`, e.g. `"Done. 3 tokens updated."`).

2. Physics & Lifecycle (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Newton impulse thinking (`500ms` arc swing + `98ms` wave): outer dot traces an invisible circular pendulum arc (`L=16.5`, `θ_max=0.72 rad`), closes the `1.4px` gap to physically kiss the neighbor edge on impact (`squash` `680/0.62`, return rebound `520/0.74`), firing a Gaussian momentum pulse (`scale +0.24`, forward nudge `0.95px`) sequentially across dots `1 -> 2 -> 3` before launching the opposite dot.
- 5 -> 1 symmetrical handoff: outer 4 circles converge (`340/0.80`) into the center circle (`i=2`) and fade cleanly on arrival as the center dot absorbs their mass with one crisp spring pulse (`460/0.64`) and rises to full ink (`opacity 1.0`); simultaneously the icon slot tightens (`58px -> 8px`, `310/0.84`) while the reply slot expands (`0px -> measured width` via `ResizeObserver` + `document.fonts.ready`) and words stream left-to-right (`52ms` stagger, `220ms` cubic ease, `5px -> 0` glide, `2.1px -> 0` blur clear).
- Click & A11y: clicking while thinking reveals the reply immediately; clicking after reply retracts the line back into the single `6px` dot, splits the 4 outer dots back out, and rotates to the next reply; `sr-only role="status"`; reduced motion snaps cleanly; 0% idle CPU when inactive, hidden, or settled.

3. Verify
- Thinking renders only the 5 centered circles with physical contact strikes and readable `98ms` impulse transfer; handoff merges 5 circles cleanly into 1 calm `6px` bullet dot with subtle absorption pulse and unfolds horizontally into a crisp single-line reply in Light & Dark at 0% idle CPU.
