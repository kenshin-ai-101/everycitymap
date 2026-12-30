/**
 * [INPUT]: 静态依赖 ./types 与默认英文包 ./en，其余 7 种语言按需动态导入
 * [OUTPUT]: 对外提供 DEFAULT_LOCALE、LOCALE_OPTIONS、isLocale、getLocaleOption、formatMsg、detectBrowserLocale、renderProgressText、getLoadedMessages、preloadLocaleMessages 与 subscribeLoadedMessages
 * [POS]: i18n 的按需运行时入口，避免首屏打包未使用的 7 套语言包，被 I18nProvider、LanguageSwitcher、导出进度与反向地理编码路由消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { en } from './en';
import {
  LOCALE_OPTIONS,
  type Locale,
  type LocaleOption,
  type Messages,
} from './types';

export { LOCALE_OPTIONS, type Locale, type LocaleOption, type Messages };

export const DEFAULT_LOCALE: Locale = 'en';

const VALID_LOCALES = new Set<string>(LOCALE_OPTIONS.map((opt) => opt.code));
const loadedMessages = new Map<Locale, Messages>([['en', en]]);
const loadingPromises = new Map<Locale, Promise<Messages>>();
const listeners = new Set<() => void>();

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && VALID_LOCALES.has(value);
}

export function getLocaleOption(locale: Locale): LocaleOption {
  return (
    LOCALE_OPTIONS.find((opt) => opt.code === locale) ?? LOCALE_OPTIONS[2]
  );
}

export function getDefaultMessages(): Messages {
  return en;
}

export function getLoadedMessages(locale: Locale): Messages {
  return loadedMessages.get(locale) ?? en;
}

export function subscribeLoadedMessages(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

async function importLocaleBundle(locale: Locale): Promise<Messages> {
  switch (locale) {
    case 'zh-CN':
      return (await import('./zh-CN')).zhCN;
    case 'zh-TW':
      return (await import('./zh-TW')).zhTW;
    case 'ja':
      return (await import('./ja')).ja;
    case 'ko':
      return (await import('./ko')).ko;
    case 'es':
      return (await import('./es')).es;
    case 'de':
      return (await import('./de')).de;
    case 'fr':
      return (await import('./fr')).fr;
    case 'en':
    default:
      return en;
  }
}

export function preloadLocaleMessages(locale: Locale): Promise<Messages> {
  const cached = loadedMessages.get(locale);
  if (cached) return Promise.resolve(cached);
  const existing = loadingPromises.get(locale);
  if (existing) return existing;

  const task = importLocaleBundle(locale)
    .then((bundle) => {
      loadedMessages.set(locale, bundle);
      loadingPromises.delete(locale);
      listeners.forEach((fn) => fn());
      return bundle;
    })
    .catch(() => {
      loadingPromises.delete(locale);
      return en;
    });
  loadingPromises.set(locale, task);
  return task;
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
  const candidates =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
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
