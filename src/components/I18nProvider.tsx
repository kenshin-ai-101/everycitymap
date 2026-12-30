/**
 * [INPUT]: 依赖 @/lib/i18n/runtime 的按需语言包加载器，
 *          依赖 react 的 useSyncExternalStore 订阅 localStorage 中的语言偏好与已加载语言包缓存
 * [OUTPUT]: 对外提供 I18nProvider 组件、useI18n hook（locale/localeOption/setLocale/m/fmt）
 * [POS]: components 层的多语言上下文根，挂载于 app/layout，被所有客户端组件消费；
 *        仅首屏静态携带 en，其余 7 套语言按需异步加载，LanguageSwitcher 通过 setLocale 写入
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  DEFAULT_LOCALE,
  detectBrowserLocale,
  formatMsg,
  getDefaultMessages,
  getLoadedMessages,
  getLocaleOption,
  isLocale,
  preloadLocaleMessages,
  subscribeLoadedMessages,
  type Locale,
  type LocaleOption,
  type Messages,
} from '@/lib/i18n/runtime';

/* ========================================================================
 * 语言偏好外部存储
 * localStorage 是真正的事实来源；用 useSyncExternalStore 订阅它：
 *   - 服务端/水合阶段恒为 DEFAULT_LOCALE，杜绝 hydration mismatch
 *   - 水合后自动切到 用户保存值 → 浏览器语言
 *   - storage 事件让多个标签页同步切换
 * ======================================================================== */
const STORAGE_KEY = 'ecm-locale';
const listeners = new Set<() => void>();

function readStoredLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // 隐私模式等场景下 storage 不可用，退回浏览器语言
  }
  return detectBrowserLocale();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

function writeStoredLocale(next: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 写入失败时仍通知订阅者，至少本次会话内生效
  }
  listeners.forEach((fn) => fn());
}

const getServerLocale = (): Locale => DEFAULT_LOCALE;

/* ========================================================================
 * Context
 * ======================================================================== */
interface I18nContextValue {
  locale: Locale;
  localeOption: LocaleOption;
  setLocale: (next: Locale) => void;
  m: Messages;
  fmt: (template: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, readStoredLocale, getServerLocale);
  const getCurrentMessages = useCallback(() => getLoadedMessages(locale), [locale]);
  const messages = useSyncExternalStore(
    subscribeLoadedMessages,
    getCurrentMessages,
    getDefaultMessages
  );

  // <html lang> 是外部 DOM，同时触发非英文语言包按需加载
  useEffect(() => {
    document.documentElement.lang = getLocaleOption(locale).htmlLang;
    void preloadLocaleMessages(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    void preloadLocaleMessages(next);
    writeStoredLocale(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      localeOption: getLocaleOption(locale),
      setLocale,
      m: messages,
      fmt: formatMsg,
    }),
    [locale, setLocale, messages]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

const FALLBACK_CONTEXT: I18nContextValue = {
  locale: DEFAULT_LOCALE,
  localeOption: getLocaleOption(DEFAULT_LOCALE),
  setLocale: () => {},
  m: getDefaultMessages(),
  fmt: formatMsg,
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext) ?? FALLBACK_CONTEXT;
}
