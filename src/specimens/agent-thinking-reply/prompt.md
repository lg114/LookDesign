Build a boxless Agent Thinking to Reply component (`react` only; zero external CSS/icons): while thinking, only a centered 5-dot stringless Newton impulse loader oscillates cleanly with physical edge-kiss impacts and a `98ms` momentum wave (zero "Thinking" label); once ready, the 5 dots fuse into a crisp 4-point AI spark (`✦`), glide cleanly to the top-left beside `"Thought for 2s"`, and expand into a blur-to-sharp streamed reply.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `presets` (`{ thoughtLabel, reply }[]`), `thinkDurationMs` (`2250ms`), `autoRun` (`true`), and `onReplyComplete`.

1. Visuals & Tokens (boxless direct-on-canvas typography, zero outer borders/shadows)
- Thinking state (pure silent silhouette, dead-centered horizontally and vertically): 5 monochrome flat circles (`r=3.0`, `7.4px` pitch, Light `#141414`, Dark `#F2F2F2`; resting `opacity 0.28`, active dot & passing wave `opacity 1.0`). Zero text shown during thinking.
- Reply header (`h-[26px] gap-[8px]`): the fused 4-point geometric spark (`✦`, `15px` slot) glides cleanly from center to left while quiet `"Thought for 2s"` (`12px`, `#787878`/`#7A7A7A`) fades in beside it, with a hover-revealed Replay glyph once settled.
- Streamed reply (`pt-[8px] text-[13.5px] leading-[1.52]`): full-width editorial paragraph (`#1D1D1D`/`#E6E6E6`) pre-measured via `ResizeObserver` + `document.fonts.ready` for zero mid-stream layout jumps.

2. Physics & Lifecycle (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Newton impulse thinking (`500ms` arc swing + `98ms` wave): outer dot traces an invisible circular pendulum arc (`L=16.5`, `θ_max=0.72 rad`), closes the `1.4px` gap to physically kiss the neighbor edge on impact (`squash` `680/0.62`, return rebound `520/0.74`), firing a Gaussian momentum pulse (`scale +0.24`, forward nudge `0.95px`) sequentially across dots `1 -> 2 -> 3` before launching the opposite dot.
- Handoff to reply: 5 dots converge (`340/0.80`) into the popping AI spark (`420/0.74`), slot width & horizontal offset glide (`310/0.84`) from center (`58px`) to left-docked (`15px`), reply height springs open (`300/0.86`), and words stream sequentially (`44ms` stagger, `210ms` cubic ease + `2.2px -> 0` blur clear).
- Click & A11y: clicking while thinking reveals the reply immediately; clicking after reply smoothly collapses and returns to the centered silent Newton loader for the next cycle; `sr-only role="status"`; reduced motion snaps cleanly without blur; 0% idle CPU when inactive, hidden, or done.

3. Verify
- Thinking renders only the centered 5-dot Newton impulse loader with crisp edge-kiss strikes and visible `98ms` momentum transfer; handoff fuses dots into `✦`, glides left into `"Thought for 2s"`, and streams the reply smoothly with zero layout jump in Light & Dark at 0% idle CPU.
