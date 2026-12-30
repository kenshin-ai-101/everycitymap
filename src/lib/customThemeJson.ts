/**
 * [INPUT]: 依赖 ./themes 的 THEMES/getTheme 与 ./types 的 ThemeId/ThemeColorTriplet
 * [OUTPUT]: 对外提供 CustomThemeJsonPayload、normalizeHexColor、exportThemeToJson、parseCustomThemeJson、encodeThemeColorsParam、decodeThemeColorsParam 与 buildThemeShareUrl
 * [POS]: lib 的自定义 JSON 主题序列化、校验与分享链接编解码层，同时兼容 EveryCityMap v1 与 maptoposter JSON 格式
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { THEMES, getTheme } from './themes';
import type { ThemeColorTriplet, ThemeId } from './types';

export interface CustomThemeJsonPayload {
  schema: 'everycitymap-theme/v1';
  name: string;
  baseTheme: ThemeId;
  colors: ThemeColorTriplet;
  createdAt?: string;
}

export type ParseCustomThemeResult =
  | {
      ok: true;
      format: 'everycitymap-v1' | 'maptoposter';
      name: string;
      baseTheme: ThemeId;
      colors: ThemeColorTriplet;
    }
  | {
      ok: false;
      error: string;
    };

const VALID_THEME_IDS = new Set<string>(THEMES.map((t) => t.id));

export function normalizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((c) => c + c)
      .join('')
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

function relativeLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function inferBaseThemeFromColors(bgHex: string): ThemeId {
  const lum = relativeLuminance(bgHex);
  if (lum < 0.28) return 'midnight';
  const n = parseInt(bgHex.slice(1), 16);
  const r = (n >> 16) & 255;
  const b = n & 255;
  if (r - b > 14) return 'paper';
  return 'atlas';
}

export function exportThemeToJson(
  themeId: ThemeId,
  colors: ThemeColorTriplet,
  customName?: string
): string {
  const theme = getTheme(themeId);
  const payload: CustomThemeJsonPayload = {
    schema: 'everycitymap-theme/v1',
    name: customName?.trim() || `${theme.name} Custom`,
    baseTheme: themeId,
    colors: [
      normalizeHexColor(colors[0]) ?? theme.swatchColors[0],
      normalizeHexColor(colors[1]) ?? theme.swatchColors[1],
      normalizeHexColor(colors[2]) ?? theme.swatchColors[2],
    ],
  };
  return JSON.stringify(payload, null, 2);
}

export function parseCustomThemeJson(raw: string): ParseCustomThemeResult {
  if (!raw || !raw.trim()) {
    return { ok: false, error: 'Empty JSON input' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Malformed JSON syntax' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON object' };
  }
  const obj = parsed as Record<string, unknown>;

  // 1. Native EveryCityMap v1 schema: { baseTheme?, colors: [base, water, accent], name? }
  if (Array.isArray(obj.colors)) {
    if (obj.colors.length !== 3) {
      return { ok: false, error: 'colors must contain exactly 3 hex values [base, water, accent]' };
    }
    const c0 = normalizeHexColor(obj.colors[0]);
    const c1 = normalizeHexColor(obj.colors[1]);
    const c2 = normalizeHexColor(obj.colors[2]);
    if (!c0 || !c1 || !c2) {
      return { ok: false, error: 'All colors entries must be valid #RRGGBB hex strings' };
    }
    const rawBase = typeof obj.baseTheme === 'string' ? obj.baseTheme.trim() : '';
    const baseTheme: ThemeId = VALID_THEME_IDS.has(rawBase)
      ? (rawBase as ThemeId)
      : inferBaseThemeFromColors(c0);
    const name =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 48)
        : getTheme(baseTheme).name;
    return {
      ok: true,
      format: 'everycitymap-v1',
      name,
      baseTheme,
      colors: [c0, c1, c2],
    };
  }

  // 2. maptoposter compatible schema: { bg, water, text / road_motorway / parks, name? }
  if (typeof obj.bg === 'string' && typeof obj.water === 'string') {
    const bg = normalizeHexColor(obj.bg);
    const water = normalizeHexColor(obj.water);
    const accent =
      normalizeHexColor(obj.road_motorway) ??
      normalizeHexColor(obj.text) ??
      normalizeHexColor(obj.parks) ??
      normalizeHexColor(obj.road_primary);
    if (!bg || !water || !accent) {
      return { ok: false, error: 'maptoposter theme requires valid hex bg, water, and accent/text' };
    }
    const baseTheme = inferBaseThemeFromColors(bg);
    const name =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 48)
        : 'Imported Poster Theme';
    return {
      ok: true,
      format: 'maptoposter',
      name,
      baseTheme,
      colors: [bg, water, accent],
    };
  }

  return {
    ok: false,
    error: 'Missing colors: [base, water, accent] (or maptoposter bg/water/text)',
  };
}

export function encodeThemeColorsParam(colors: ThemeColorTriplet): string {
  return colors.map((c) => (normalizeHexColor(c) ?? '#000000').slice(1)).join(',');
}

export function decodeThemeColorsParam(param: string | null): ThemeColorTriplet | null {
  if (!param) return null;
  const parts = param.split(',').map((s) => normalizeHexColor(s));
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return [parts[0], parts[1], parts[2]];
}

export function buildThemeShareUrl(
  baseUrl: string,
  themeId: ThemeId,
  colors: ThemeColorTriplet
): string {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('theme', themeId);
    url.searchParams.set('cc', encodeThemeColorsParam(colors));
    return url.toString();
  } catch {
    return `?theme=${encodeURIComponent(themeId)}&cc=${encodeThemeColorsParam(colors)}`;
  }
}
