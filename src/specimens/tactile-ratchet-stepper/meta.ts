import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-001",
  slug: "tactile-ratchet-stepper",
  visualId: "tactile-ratchet-stepper",
  titleZh: "弹性数字步进器",
  titleEn: "Tactile Number Stepper",
  subtitleZh: "组件 · 触感阻尼步进器",
  subtitleEn: "Component · Tactile drag stepper",
  introZh:
    "极简暗色玻璃胶囊步进器：以细腻 1px 描边与纯黑白透明度层级替代高饱和变色，支持 ±1 点按、长按连发与阻尼拖拽快拨。",
  introEn:
    "A minimalist monochrome dark-glass pill stepper pairing 1px hairlines and restrained opacity hierarchy with ±1 taps, hold-to-repeat, and rubber-band scrubbing.",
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
    "拖拽快拨：支持单击、长按加速与左右阻尼拖拽，松手由二阶弹簧弹回居中。",
    "逐位滚筒：暗色玻璃滑块内置纯白滚动数字与 24ms 进位错峰，9 ↔ 10 宽度平滑伸缩。",
    "纯黑白反馈：以 22% / 45% / 100% 透明度区分锁定、静息与激活态，触界时触发克制的描边提亮与阻尼回震。",
  ],
  designNotesEn: [
    "Drag scrubbing: ±1 taps, accelerating hold, and rubber-band horizontal drag with 2nd-order spring snap-back.",
    "Rolling digits: Crisp white per-digit drum inside a flat dark capsule with 24ms carry stagger and 9 ↔ 10 width easing.",
    "Monochrome feedback: 22% / 45% / 100% opacity hierarchy replaces semantic colors; hitting 0 or 12 pulses the hairline rim with a damped recoil.",
  ],
};
