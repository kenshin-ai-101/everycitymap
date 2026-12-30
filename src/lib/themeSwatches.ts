/**
 * [INPUT]: 零运行时依赖（仅类型引用 ./types）
 * [OUTPUT]: 对外提供 CoreThemeId、DECONSTRUCT_THEME_ORDER、CORE_THEME_SHORT_NAMES、THEME_COLOR_SLOTS、CORE_THEME_SWATCH_PRESETS 与 mixHex 颜色插值工具
 * [POS]: lib 的核心主题排序、简称、三色槽位预设与纯十六进制混色工具层，由 ./themes 汇总导出以保持 themes.ts 精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ThemeId } from './types';

export type CoreThemeId =
  | 'atlas'
  | 'watercolor'
  | 'wash'
  | 'paper'
  | 'ink'
  | 'metro'
  | 'blueprint'
  | 'night';

/** Top-left dropdown theme order in 3D City Section studio */
export const DECONSTRUCT_THEME_ORDER: ThemeId[] = [
  'atlas',
  'contrast',
  'beige',
  'terracotta',
  'autumn',
  'cobalt',
  'noir',
  'watercolor',
  'wash',
  'sunset',
  'pastel',
  'ocean',
  'forest',
  'copper',
  'emerald',
  'paper',
  'ink',
  'metro',
  'blueprint',
  'night',
  'midnight',
  'cyberpunk',
];

export const CORE_THEME_SHORT_NAMES: Record<CoreThemeId, string> = {
  atlas: 'Atlas',
  watercolor: 'Watercolor',
  wash: 'Ink Wash',
  paper: 'Paper',
  ink: 'Ink',
  metro: 'Metro',
  blueprint: 'Blueprint',
  night: 'Night',
};

export const THEME_COLOR_SLOTS: ReadonlyArray<{
  index: 0 | 1 | 2;
  key: 'base' | 'water' | 'accent';
  label: string;
}> = [
  { index: 0, key: 'base', label: 'Base' },
  { index: 1, key: 'water', label: 'Water' },
  { index: 2, key: 'accent', label: 'Accent' },
];

/** Curated harmonious swatch choices for the 8 core themes */
export const CORE_THEME_SWATCH_PRESETS: Record<
  CoreThemeId,
  [string[], string[], string[]]
> = {
  atlas: [
    ['#ffffff', '#f8f7f2', '#eef2f6', '#f4efe6'],
    ['#7fa2d4', '#5b92c9', '#6ab7c9', '#8ea6b8'],
    ['#f0b45b', '#e08448', '#c95c48', '#7d78c9'],
  ],
  watercolor: [
    ['#f5f3ed', '#faf6ec', '#eef6f3', '#f7efe6'],
    ['#86d3e3', '#52b8cc', '#6ea9d6', '#72c2b2'],
    ['#e6c188', '#df9b62', '#cf7a6e', '#94b572'],
  ],
  wash: [
    ['#fcf7ec', '#f5f2ea', '#eef2f3', '#f9f0e4'],
    ['#82cfe6', '#6da7bd', '#558fa8', '#98bac7'],
    ['#f0a868', '#d97a54', '#c99352', '#708491'],
  ],
  paper: [
    ['#f7f1e5', '#f2e8d4', '#ebe2ce', '#f8f4eb'],
    ['#b2c4c4', '#8ea8a8', '#9eb5c7', '#c7baa2'],
    ['#c79252', '#b06b42', '#8c7a5b', '#6d8259'],
  ],
  ink: [
    ['#faf9f6', '#f2f1ed', '#e8e8e3', '#ffffff'],
    ['#c7ccd4', '#aeb5c0', '#d5d8dd', '#9098a3'],
    ['#363940', '#181a1f', '#5c6069', '#8a4a3a'],
  ],
  metro: [
    ['#f7f4ed', '#ffffff', '#efece4', '#f2f4f7'],
    ['#bdd0dc', '#8fb5cc', '#a4c4bd', '#c7cfd6'],
    ['#e08448', '#d43528', '#d9a036', '#2e6db4'],
  ],
  blueprint: [
    ['#13294b', '#0d1f3c', '#18365e', '#102438'],
    ['#1b5894', '#134273', '#246da8', '#155269'],
    ['#3b7bc2', '#60b5f5', '#f0b85b', '#52d1c4'],
  ],
  night: [
    ['#1c1e22', '#0d1015', '#171923', '#1a181c'],
    ['#1b4659', '#162d47', '#133d3c', '#263445'],
    ['#e59a28', '#f2784b', '#60a5fa', '#a78bfa'],
  ],
};

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
