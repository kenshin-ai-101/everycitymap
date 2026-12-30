# i18n/
> L2 | 父级: /src/lib/CLAUDE.md

成员清单
types.ts: 契约中心。Locale 联合类型、LOCALE_OPTIONS、MessagesCore 与聚合接口 Messages
typesCatalog.ts: 目录与专题域类型契约分片 MessagesCatalog，由 types.ts 聚合
runtime.ts: 按需运行时入口。静态携带 en 默认字典，其余 7 套语言经 preloadLocaleMessages 动态导入缓存，提供 isLocale/getLocaleOption/formatMsg/detectBrowserLocale/renderProgressText 与订阅器
index.ts: 全量字典聚合门面。汇总 8 语言 MESSAGES 表与 getMessages，并再导出 runtime 全部接口
locales/: 8 语言按核心交互域（*.core.ts）与目录专题域（*.catalog.ts）拆分的 16 个字典分片（详见 locales/CLAUDE.md）
en.ts: 英文基准字典聚合入口
zh-CN.ts: 简体中文字典聚合入口
zh-TW.ts: 繁体中文字典聚合入口
ja.ts: 日文字典聚合入口
ko.ts: 韩文字典聚合入口
es.ts: 西班牙文字典聚合入口
de.ts: 德文字典聚合入口
fr.ts: 法文字典聚合入口

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
