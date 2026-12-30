/**
 * [INPUT]: 依赖 ./runtime 与 8 个全量语言字典
 * [OUTPUT]: 对外提供全量同步 MESSAGES 字典表、getMessages 及 runtime 全部多语言工具
 * [POS]: i18n 的全量字典聚合入口，供自动化门禁与需要同步访问全部 8 套字典的调用方使用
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
import type { Locale, Messages } from './types';

export {
  DEFAULT_LOCALE,
  detectBrowserLocale,
  formatMsg,
  getDefaultMessages,
  getLoadedMessages,
  getLocaleOption,
  isLocale,
  LOCALE_OPTIONS,
  preloadLocaleMessages,
  renderProgressText,
  subscribeLoadedMessages,
  type Locale,
  type LocaleOption,
  type Messages,
} from './runtime';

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

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? en;
}
