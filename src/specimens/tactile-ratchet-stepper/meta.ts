import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-001",
  slug: "tactile-ratchet-stepper",
  visualId: "tactile-ratchet-stepper",
  titleZh: "弹性数字步进器",
  titleEn: "Tactile Number Stepper",
  subtitleZh: "组件 · 触感阻尼步进器",
  subtitleEn: "Component · Tactile drag stepper",
  introZh: "支持点按、长按连发与阻尼拖拽快拨，松手由弹簧回弹居中。",
  introEn: "Tap, hold, or drag horizontally with spring snap-back and rolling digits.",
  deviceFrame: "stage",
  stageBackdrop: "#0E0E0E",
  categories: ["component", "animation"],
  aspectRatio: 1,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 8000,
  views: 0,
  likes: 18,
  hasDocs: true,
  alignFirst: true,
  designNotesZh: [
    "交互：点按 · 长按 · 拖拽",
    "数字：24ms 错峰滚筒",
    "边界：纯黑白阻尼回震",
  ],
  designNotesEn: [
    "Input: Tap · Hold · Drag",
    "Digits: 24ms rolling drum",
    "Bounds: Damped recoil",
  ],
};
