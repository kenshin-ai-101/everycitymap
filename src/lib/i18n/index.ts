/**
 * [INPUT]: 依赖 ./types 与 8 个语言字典
 * [OUTPUT]: 对外提供 MESSAGES、DEFAULT_LOCALE、isLocale、getMessages、getLocaleOption、formatMsg、detectBrowserLocale、renderProgressText
 * [POS]: i18n 的运行时门面，被 components/I18nProvider 与各组件消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { ja } from './ja';
import { ko } from './ko';
import { zhCN } from './zh-CN';
import { zhTW } from './zh-TW';
import {
  LOCALE_OPTIONS,
  type Locale,
  type LocaleOption,
  type Messages,
} from './types';

export { LOCALE_OPTIONS, type Locale, type LocaleOption, type Messages };

export const DEFAULT_LOCALE: Locale = 'en';

export const MESSAGES: Record<Locale, Messages> = {
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  en,
  ja,
  ko,
  es,
  de,
  fr,
};

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(MESSAGES, value)
  );
}

export function getLocaleOption(locale: Locale): LocaleOption {
  return (
    LOCALE_OPTIONS.find((opt) => opt.code === locale) ?? LOCALE_OPTIONS[2]
  );
}

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? en;
}

export function formatMsg(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language || 'en'];

  for (const raw of candidates) {
    const tag = raw.toLowerCase();
    if (
      tag.startsWith('zh-tw') ||
      tag.startsWith('zh-hk') ||
      tag.startsWith('zh-mo') ||
      tag.startsWith('zh-hant')
    ) {
      return 'zh-TW';
    }
    if (tag.startsWith('zh')) return 'zh-CN';
    if (tag.startsWith('ja')) return 'ja';
    if (tag.startsWith('ko')) return 'ko';
    if (tag.startsWith('es')) return 'es';
    if (tag.startsWith('de')) return 'de';
    if (tag.startsWith('fr')) return 'fr';
    if (tag.startsWith('en')) return 'en';
  }
  return DEFAULT_LOCALE;
}

/* ========================================================================
 * 渲染进度文案
 * exportEngine 的 onProgress 只承诺百分比语义（8/25/32-76/82/94/100），
 * 引擎内的英文 msg 仅供调试；UI 层按百分比区间映射到本地化阶段文案，
 * 从而让 lib 层保持与语言无关。
 * ======================================================================== */
export function renderProgressText(m: Messages, pct: number): string {
  if (pct >= 100) return m.export.progressReady;
  if (pct >= 94) return m.export.progressEncoding;
  if (pct >= 72) return m.export.progressCompositing;
  if (pct >= 32) return m.export.progressRenderingHd;
  if (pct >= 25) return m.export.progressStreaming;
  return m.export.progressPreparing;
}
