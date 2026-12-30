# i18n/
> L2 | 父级: /src/lib/CLAUDE.md

成员清单
types.ts: 契约中心。Locale 联合类型、LOCALE_OPTIONS（含 htmlLang / BigDataCloud / Nominatim / Wikipedia 语言码）、Messages 接口
runtime.ts: 按需运行时入口。静态携带 en 默认字典，其余 7 套语言经 preloadLocaleMessages 动态导入缓存，提供 isLocale/getLocaleOption/formatMsg/detectBrowserLocale/renderProgressText 与订阅器
index.ts: 全量字典聚合门面。汇总 8 语言 MESSAGES 表与 getMessages，并再导出 runtime 全部接口
en.ts: 英文基准字典
zh-CN.ts: 简体中文字典
zh-TW.ts: 繁体中文字典
ja.ts: 日文字典
ko.ts: 韩文字典
es.ts: 西班牙文字典
de.ts: 德文字典
fr.ts: 法文字典

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
