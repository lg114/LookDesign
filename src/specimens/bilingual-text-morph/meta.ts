import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-003",
  slug: "bilingual-text-morph",
  visualId: "bilingual-text-morph",
  titleZh: "多语言平滑切换过渡",
  titleEn: "Multilingual Text Morph",
  subtitleZh: "动效 · 多语言平滑变形",
  subtitleEn: "Animation · Multilingual text morph",
  introZh: "跨语种平滑宽度过渡与基线锁定，切换零布局抖动。",
  introEn: "Smooth width easing and baseline-locked cross-fade across scripts.",
  deviceFrame: "stage",
  stageBackdrop: "#0E0E0E",
  designNotesZh: [
    "宽度：预测量平滑伸缩",
    "基线：精确锁定不抖动",
    "过渡：180ms · 2.5px 柔化",
  ],
  designNotesEn: [
    "Width: Pre-measured ease",
    "Baseline: Zero layout shift",
    "Transition: 180ms · 2.5px blur",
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
};
