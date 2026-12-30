/**
 * [INPUT]: 依赖 ./types 的 ExportPreset
 * [OUTPUT]: 提供 EXPORT_PRESETS（社交/印刷/壁纸画幅）与 PRINT_PAPER_FORMATS（纸张物理尺寸表）
 * [POS]: lib 的导出尺寸规格表，被 ExportStudioOverlay、DeconstructView 与打印尺寸计算器共用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ExportPreset } from './types';

export const EXPORT_PRESETS: ExportPreset[] = [
  // SOCIAL (7 presets — 100% aligned to everycitymap.com)
  {
    id: 'social-rednote',
    category: 'social',
    name: 'RedNote / Editorial 3:4',
    subtitle: '3:4 Vertical Note Card',
    width: 1200,
    height: 1600,
  },
  {
    id: 'social-portrait',
    category: 'social',
    name: 'Instagram Portrait',
    subtitle: '4:5 Vertical Feed',
    width: 1080,
    height: 1350,
  },
  {
    id: 'social-square',
    category: 'social',
    name: 'Instagram / Threads 1:1',
    subtitle: '1:1 Square Post',
    width: 1080,
    height: 1080,
  },
  {
    id: 'social-story',
    category: 'social',
    name: 'Story / TikTok / Reels',
    subtitle: '9:16 Full-Screen Story',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-landscape',
    category: 'social',
    name: 'X (Twitter) / LinkedIn',
    subtitle: '16:9 Social Feed Card',
    width: 1920,
    height: 1080,
  },
  {
    id: 'social-youtube',
    category: 'social',
    name: 'YouTube Thumbnail',
    subtitle: '16:9 Video Cover',
    width: 1920,
    height: 1080,
  },
  {
    id: 'social-x-banner',
    category: 'social',
    name: 'X Profile Banner',
    subtitle: '3:1 Wide Header',
    width: 1500,
    height: 500,
  },

  // PRINT (9 presets — 100% aligned to everycitymap.com + up to 8000px HD via quality selector!)
  {
    id: 'print-a4',
    category: 'print',
    name: 'A4 Paper',
    subtitle: '21 × 29.7 cm · 300 DPI',
    width: 2480,
    height: 3508,
    printLabel: '21 × 29.7 cm · 300 DPI',
    dpi: 300,
  },
  {
    id: 'print-a3',
    category: 'print',
    name: 'A3 Poster',
    subtitle: '29.7 × 42 cm · 300 DPI',
    width: 3508,
    height: 4961,
    printLabel: '29.7 × 42 cm · 300 DPI',
    dpi: 300,
  },
  {
    id: 'print-a2',
    category: 'print',
    name: 'A2 Gallery',
    subtitle: '42 × 59.4 cm · 300 DPI',
    width: 4961,
    height: 7016,
    printLabel: '42 × 59.4 cm · 300 DPI',
    dpi: 300,
  },
  {
    id: 'print-a1',
    category: 'print',
    name: 'A1 Statement Wall',
    subtitle: '59.4 × 84.1 cm · 217 PPI',
    width: 5070,
    height: 7170,
    printLabel: '59.4 × 84.1 cm · 217 PPI',
    dpi: 217,
  },
  {
    id: 'print-50x70',
    category: 'print',
    name: 'Frame 50 × 70 cm',
    subtitle: '50 × 70 cm · 261 PPI',
    width: 5140,
    height: 7196,
    printLabel: '50 × 70 cm · 261 PPI',
    dpi: 261,
  },
  {
    id: 'print-us-letter',
    category: 'print',
    name: 'US Letter',
    subtitle: '8.5 × 11 in · 300 DPI',
    width: 2550,
    height: 3300,
    printLabel: '8.5 × 11 in · 300 DPI',
    dpi: 300,
  },
  {
    id: 'print-18x24',
    category: 'print',
    name: 'Poster 18 × 24"',
    subtitle: '45.7 × 61 cm · 300 DPI',
    width: 5400,
    height: 7200,
    printLabel: '45.7 × 61 cm · 300 DPI',
    dpi: 300,
  },
  {
    id: 'print-24x36',
    category: 'print',
    name: 'Poster 24 × 36"',
    subtitle: '61 × 91.4 cm · 200 PPI',
    width: 4800,
    height: 7200,
    printLabel: '61 × 91.4 cm · 200 PPI',
    dpi: 200,
  },
  {
    id: 'print-square-18',
    category: 'print',
    name: 'Square 18 × 18"',
    subtitle: '45.7 × 45.7 cm · 300 DPI',
    width: 5400,
    height: 5400,
    printLabel: '45.7 × 45.7 cm · 300 DPI',
    dpi: 300,
  },

  // WALLPAPER (7 presets — 100% aligned to everycitymap.com)
  {
    id: 'wallpaper-4k',
    category: 'wallpaper',
    name: 'Desktop 4K UHD',
    subtitle: '16:9 Widescreen Display',
    width: 3840,
    height: 2160,
  },
  {
    id: 'wallpaper-macbook',
    category: 'wallpaper',
    name: 'MacBook / Studio',
    subtitle: '16:10 Retina Display',
    width: 3456,
    height: 2234,
  },
  {
    id: 'wallpaper-5k',
    category: 'wallpaper',
    name: 'Ultrawide 5K2K',
    subtitle: '21:9 Curved Display · 5120 × 2160',
    width: 5120,
    height: 2160,
  },
  {
    id: 'wallpaper-iphone-max',
    category: 'wallpaper',
    name: 'iPhone 17 / 16 Pro Max',
    subtitle: 'Lock Screen Wallpaper',
    width: 1320,
    height: 2868,
  },
  {
    id: 'wallpaper-iphone-pro',
    category: 'wallpaper',
    name: 'iPhone 17 / 16 Pro',
    subtitle: 'Lock Screen Wallpaper',
    width: 1206,
    height: 2622,
  },
  {
    id: 'wallpaper-phone',
    category: 'wallpaper',
    name: 'Samsung S26 Ultra',
    subtitle: 'QHD+ Lock Screen',
    width: 1440,
    height: 3120,
  },
  {
    id: 'wallpaper-tablet',
    category: 'wallpaper',
    name: 'iPad Pro 13"',
    subtitle: 'Tablet Wallpaper',
    width: 2752,
    height: 2064,
  },
];

export interface PrintPaperFormat {
  id: string;
  name: string;
  widthIn: number;
  heightIn: number;
  widthCm: number;
  heightCm: number;
  labelMetric: string;
  labelImperial: string;
  px300W: number;
  px300H: number;
}

export const PRINT_PAPER_FORMATS: PrintPaperFormat[] = [
  { id: 'a4', name: 'A4', widthIn: 8.27, heightIn: 11.69, widthCm: 21, heightCm: 29.7, labelMetric: '21 × 29.7 cm', labelImperial: '8.3 × 11.7 in', px300W: 2480, px300H: 3508 },
  { id: 'a3', name: 'A3', widthIn: 11.69, heightIn: 16.54, widthCm: 29.7, heightCm: 42, labelMetric: '29.7 × 42 cm', labelImperial: '11.7 × 16.5 in', px300W: 3508, px300H: 4961 },
  { id: 'a2', name: 'A2', widthIn: 16.54, heightIn: 23.39, widthCm: 42, heightCm: 59.4, labelMetric: '42 × 59.4 cm', labelImperial: '16.5 × 23.4 in', px300W: 4961, px300H: 7016 },
  { id: 'a1', name: 'A1', widthIn: 23.39, heightIn: 33.11, widthCm: 59.4, heightCm: 84.1, labelMetric: '59.4 × 84.1 cm', labelImperial: '23.4 × 33.1 in', px300W: 7016, px300H: 9933 },
  { id: '8x10', name: '8 × 10', widthIn: 8, heightIn: 10, widthCm: 20.3, heightCm: 25.4, labelMetric: '20.3 × 25.4 cm', labelImperial: '8 × 10 in', px300W: 2400, px300H: 3000 },
  { id: '12x18', name: '12 × 18', widthIn: 12, heightIn: 18, widthCm: 30.5, heightCm: 45.7, labelMetric: '30.5 × 45.7 cm', labelImperial: '12 × 18 in', px300W: 3600, px300H: 5400 },
  { id: '18x24', name: '18 × 24', widthIn: 18, heightIn: 24, widthCm: 45.7, heightCm: 61, labelMetric: '45.7 × 61 cm', labelImperial: '18 × 24 in', px300W: 5400, px300H: 7200 },
  { id: '24x36', name: '24 × 36', widthIn: 24, heightIn: 36, widthCm: 61, heightCm: 91.4, labelMetric: '61 × 91.4 cm', labelImperial: '24 × 36 in', px300W: 7200, px300H: 10800 },
];
