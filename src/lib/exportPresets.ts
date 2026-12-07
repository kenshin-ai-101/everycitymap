import type { ExportPreset } from './types';

export const EXPORT_PRESETS: ExportPreset[] = [
  // SOCIAL
  {
    id: 'social-square',
    category: 'social',
    name: 'Square 1:1',
    subtitle: 'Instagram · X · Threads',
    width: 1080,
    height: 1080,
  },
  {
    id: 'social-portrait',
    category: 'social',
    name: 'Portrait 4:5',
    subtitle: 'Instagram Feed · Rednote',
    width: 1080,
    height: 1350,
  },
  {
    id: 'social-story',
    category: 'social',
    name: 'Story 9:16',
    subtitle: 'Reels · Stories · Shorts',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-landscape',
    category: 'social',
    name: 'Landscape 16:9',
    subtitle: 'X · Slides · YouTube',
    width: 1920,
    height: 1080,
  },
  // PRINT
  {
    id: 'print-square-18',
    category: 'print',
    name: 'Square 18 × 18"',
    subtitle: '45.7 × 45.7 cm · 300 DPI',
    width: 5400,
    height: 5400,
    printLabel: '18 × 18 in · 45.7 × 45.7 cm',
    dpi: 300,
  },
  {
    id: 'print-square-8k',
    category: 'print',
    name: 'Gallery Square 8K',
    subtitle: '8000 × 8000 px · Ultra HD',
    width: 8000,
    height: 8000,
    printLabel: '26.7 × 26.7 in · 67.7 × 67.7 cm',
    dpi: 300,
  },
  {
    id: 'print-a4',
    category: 'print',
    name: 'A4 Poster',
    subtitle: '21 × 29.7 cm · 300 DPI',
    width: 2480,
    height: 3508,
    printLabel: '21 × 29.7 cm',
    dpi: 300,
  },
  {
    id: 'print-a3',
    category: 'print',
    name: 'A3 Poster',
    subtitle: '29.7 × 42 cm · 300 DPI',
    width: 3508,
    height: 4961,
    printLabel: '29.7 × 42 cm',
    dpi: 300,
  },
  {
    id: 'print-a2',
    category: 'print',
    name: 'A2 Gallery Print',
    subtitle: '42 × 59.4 cm · 300 DPI',
    width: 4961,
    height: 7016,
    printLabel: '42 × 59.4 cm',
    dpi: 300,
  },
  {
    id: 'print-18x24',
    category: 'print',
    name: '18 × 24" Poster',
    subtitle: '45.7 × 61 cm · 300 DPI',
    width: 5400,
    height: 7200,
    printLabel: '18 × 24 in · 45.7 × 61 cm',
    dpi: 300,
  },
  {
    id: 'print-24x36',
    category: 'print',
    name: '24 × 36" Studio 8K',
    subtitle: '61 × 91.4 cm · 8000px long edge',
    width: 5333,
    height: 8000,
    printLabel: '24 × 36 in · 61 × 91.4 cm',
    dpi: 222,
  },
  // WALLPAPER
  {
    id: 'wallpaper-4k',
    category: 'wallpaper',
    name: 'Desktop 4K UHD',
    subtitle: '3840 × 2160 · 16:9',
    width: 3840,
    height: 2160,
  },
  {
    id: 'wallpaper-5k',
    category: 'wallpaper',
    name: 'Ultrawide 5K',
    subtitle: '5120 × 2160 · 21:9',
    width: 5120,
    height: 2160,
  },
  {
    id: 'wallpaper-phone',
    category: 'wallpaper',
    name: 'Phone Lock Screen',
    subtitle: '1440 × 3200 · 9:20',
    width: 1440,
    height: 3200,
  },
  {
    id: 'wallpaper-tablet',
    category: 'wallpaper',
    name: 'iPad / Tablet Pro',
    subtitle: '2732 × 2048 · 4:3',
    width: 2732,
    height: 2048,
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
