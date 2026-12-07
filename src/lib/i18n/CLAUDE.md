# i18n/
> L2 | 父级: /src/lib/CLAUDE.md

成员清单
types.ts: 契约中心。Locale 联合类型、LOCALE_OPTIONS（含 htmlLang / BigDataCloud / Nominatim / Wikipedia 语言码，为后续本地化地理编码预留）、Messages 接口；themes/strata（剖面分层）/holidayThemes/giftMarks 以领域 ID 为键（Record<ThemeId,…> 等），领域模型增删 ID 时编译器会强制所有字典同步
index.ts: 运行时门面。MESSAGES 注册表、isLocale/getMessages/getLocaleOption、formatMsg（`{var}` 插值）、detectBrowserLocale（zh-TW/HK/MO/Hant → 繁体）、renderProgressText（导出引擎百分比 → 本地化阶段文案）
en.ts: 基准字典，其他语言的 key 集合与 `{占位符}` 必须与之完全一致
zh-CN.ts: 简体中文字典
zh-TW.ts: 繁体中文字典
ja.ts: 日文字典
ko.ts: 韩文字典
es.ts: 西班牙文字典
de.ts: 德文字典
fr.ts: 法文字典

设计决策
- 字典是普通 TS 对象而非 JSON：靠 `Messages` 类型在编译期保证 8 语言 key 完备，无需运行时校验。
- 只服务 UI 文案；lib 引擎产生的英文 msg 仅作调试，不进入界面。
- 新增文案：先改 types.ts，再改 8 个字典；tsc 会指出遗漏。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
