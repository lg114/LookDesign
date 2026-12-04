import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-003",
  slug: "bilingual-text-morph",
  visualId: "bilingual-text-morph",
  titleZh: "多语言平滑切换过渡",
  titleEn: "Multilingual Text Morph",
  subtitleZh: "动效 · 多语言 Landing Page 实时过渡",
  subtitleEn: "Animation · Localized landing page morph",
  introZh:
    "置于真实的产品 Landing Page 浏览器窗格中：包含顶栏导航、语言切换控件、发布徽章、双行主标题、副标题与双操作按钮，四语种切换时全页面协同基线过渡。",
  introEn:
    "Embedded inside a complete product landing page window—nav links, release badge, display hero, subtitle, and dual CTAs morph smoothly without baseline shift.",
  stageBackdrop: "radial-gradient(ellipse at 50% -10%, #1E2E42 0%, #15202E 54%, #10151D 100%)",
  designNotesZh: [
    "支持任意 N 种语言：基于通用 `Record<Locale, string>` 映射测量各语言宽度并显式过渡 width，相邻控件顺滑让位。",
    "基线对齐不偏移：活跃语种保持 relative 占位、其余非活跃语种全部 absolute 叠放，避免长文本把短文本中心推偏。",
    "短促微模糊错峰：默认 180ms 淡换配合 2.5px 微模糊与 ±2px 轻过渡，相邻标签依次错峰 25ms，Demo 可实时切换四种语言与三项参数。",
  ],
  designNotesEn: [
    "Arbitrary N-language support: accepts any locale dictionary map, measures all strings off-flow, and eases container width cleanly.",
    "Locked baseline without drift: only the active locale stays relative in flow while all inactive locales sit absolute top-0 left-0.",
    "Short micro-blur & stagger: 180ms dissolve + 2.5px blur rippled across siblings at 25ms, live-testable across ZH / EN / JA / FR.",
  ],
  categories: ["component", "animation"],
  aspectRatio: 1.6,
  hasVideo: true,
  posterProgress: 0.35,
  durationMs: 4800,
  views: 0,
  likes: 16,
  hasDocs: true,
  alignFirst: true,
  controls: [
    { key: "duration", labelZh: "切换时长", labelEn: "Duration", min: 100, max: 380, step: 20, defaultValue: 180, unit: "ms" },
    { key: "blur", labelZh: "模糊强度", labelEn: "Blur", min: 0, max: 6, step: 0.5, defaultValue: 2.5, unit: "px" },
    { key: "stagger", labelZh: "相邻错峰", labelEn: "Stagger", min: 0, max: 70, step: 5, defaultValue: 25, unit: "ms" },
  ],
};
