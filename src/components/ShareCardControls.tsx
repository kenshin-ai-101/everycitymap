/**
 * [INPUT]: 依赖 lucide-react、@/lib/holidayFrames、@/lib/posterMockupRenderer 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ShareSocialPlatform、ShareStyleControls 与 ShareSocialActionBar，承接分享卡装裱明信片/节日风格选择器与 7 平台一键分享栏
 * [POS]: components 的 ShareModal 拆分控件子模块，由 ShareModal 消费以收敛弹窗主编排器体积
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  Check,
  Copy,
  Download,
  Frame,
  Share2,
  TreePine,
} from 'lucide-react';
import {
  HOLIDAY_THEME_LIST,
  type ShareCardStyleId,
} from '@/lib/holidayFrames';
import {
  FRAME_STYLES,
  type FrameFinishId,
  type MockupSceneId,
} from '@/lib/posterMockupRenderer';
import { useI18n } from './I18nProvider';

export type ShareSocialPlatform =
  | 'x'
  | 'threads'
  | 'instagram'
  | 'reddit'
  | 'pinterest'
  | 'linkedin'
  | 'facebook';

export interface ShareStyleControlsProps {
  mockupScene: MockupSceneId;
  mockupFinish: FrameFinishId;
  cardStyle: ShareCardStyleId;
  holidayGreeting: string;
  onChangeMockupScene: (scene: MockupSceneId) => void;
  onChangeMockupFinish: (finish: FrameFinishId) => void;
  onChangeCardStyle: (style: ShareCardStyleId) => void;
  onChangeHolidayGreeting: (text: string) => void;
}

export function ShareStyleControls({
  mockupScene,
  mockupFinish,
  cardStyle,
  holidayGreeting,
  onChangeMockupScene,
  onChangeMockupFinish,
  onChangeCardStyle,
  onChangeHolidayGreeting,
}: ShareStyleControlsProps) {
  const { m } = useI18n();

  return (
    <>
      {/* Postcard Framed Mockup Backdrop Selector */}
      <div className="rounded-2xl border border-black/10 bg-neutral-50/75 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
            <Frame className="h-3.5 w-3.5 text-neutral-700" />
            <span>{m.share.postcardArtwork}</span>
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'flat', label: m.share.postcardMapView },
              { id: 'living', label: m.export.mockupLiving },
              { id: 'gallery', label: m.export.mockupGallery },
              { id: 'desk', label: m.export.mockupDesk },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              data-testid={`share-mockup-${id}`}
              onClick={() => onChangeMockupScene(id)}
              className={`truncate rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition ${
                mockupScene === id
                  ? 'border-neutral-950 bg-neutral-950 text-white'
                  : 'border-black/10 bg-white text-neutral-700 hover:border-black/25'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {mockupScene !== 'flat' && (
          <div className="mt-2 flex items-center gap-1.5">
            {(
              [
                { id: 'black', label: m.export.frameBlack },
                { id: 'oak', label: m.export.frameOak },
                { id: 'walnut', label: m.export.frameWalnut },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                data-testid={`share-frame-${id}`}
                onClick={() => onChangeMockupFinish(id)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                  mockupFinish === id
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-black/12 bg-white text-neutral-600 hover:border-black/25'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: FRAME_STYLES[id].swatch }}
                />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Holiday card style box */}
      <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-b from-emerald-50/45 to-teal-50/20 p-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
            <TreePine className="h-3.5 w-3.5 text-emerald-700" />
            <span>{m.share.holidayCardStyle}</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeCardStyle('classic')}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
              cardStyle === 'classic'
                ? 'border-neutral-950 bg-white font-semibold text-neutral-950 shadow-2xs'
                : 'border-black/12 bg-white/70 text-neutral-500 hover:border-black/25 hover:text-neutral-900'
            }`}
          >
            {m.share.classic}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {HOLIDAY_THEME_LIST.map((ht) => {
            const active = cardStyle === ht.id;
            return (
              <button
                key={ht.id}
                type="button"
                onClick={() => onChangeCardStyle(ht.id)}
                className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-left text-xs transition ${
                  active
                    ? 'border-emerald-600 bg-white font-semibold text-neutral-950 shadow-2xs ring-1 ring-emerald-600/20'
                    : 'border-black/10 bg-white/80 text-neutral-700 hover:border-black/25 hover:bg-white'
                }`}
              >
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-black/10 bg-white">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: ht.dotColor }}
                  />
                </span>
                <span className="truncate">{m.holidayThemes[ht.id]}</span>
              </button>
            );
          })}
        </div>

        {cardStyle !== 'classic' && (
          <div className="mt-2">
            <input
              type="text"
              value={holidayGreeting}
              onChange={(e) => onChangeHolidayGreeting(e.target.value)}
              placeholder="Merry Christmas 2026"
              maxLength={48}
              className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-600"
            />
          </div>
        )}
      </div>
    </>
  );
}

export interface ShareSocialActionBarProps {
  disabled: boolean;
  shareUrl: string;
  copied: boolean;
  shareFeedback: string | null;
  onShareImage: () => void;
  onSaveCard: () => void;
  onOpenSocial: (platform: ShareSocialPlatform) => void;
  onCopyLink: () => void;
}

export function ShareSocialActionBar({
  disabled,
  shareUrl,
  copied,
  shareFeedback,
  onShareImage,
  onSaveCard,
  onOpenSocial,
  onCopyLink,
}: ShareSocialActionBarProps) {
  const { m } = useI18n();

  return (
    <div className="space-y-2.5 pt-1">
      <button
        type="button"
        disabled={disabled}
        onClick={onShareImage}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-black/14 bg-white py-2.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
      >
        <Share2 className="h-3.5 w-3.5" />
        <span>{m.share.shareImage}</span>
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={onSaveCard}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{m.share.saveShareCard}</span>
      </button>

      {shareFeedback && (
        <div className="text-center text-[11px] font-medium text-emerald-700">
          {shareFeedback}
        </div>
      )}

      {/* 7 Social Quick-Share Icons */}
      <div className="flex flex-wrap items-center gap-3 px-0.5 py-1">
        <button
          type="button"
          title={m.share.shareOnX}
          aria-label={m.share.shareOnX}
          onClick={() => onOpenSocial('x')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnThreads}
          aria-label={m.share.shareOnThreads}
          onClick={() => onOpenSocial('threads')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
        >
          <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] fill-none stroke-current" strokeWidth="1.9">
            <path d="M19 12a7 7 0 1 0-3.2 5.9" strokeLinecap="round" />
            <path d="M15.5 11.8c0-2-1.4-3.3-3.4-3.3-1.9 0-3.4 1.3-3.4 3.4 0 2.1 1.4 3.5 3.4 3.5 1.8 0 3.2-1.1 3.4-3.1v-2.2c0-2.5-1.5-4.3-4.1-4.3" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnInstagram}
          aria-label={m.share.shareOnInstagram}
          onClick={() => onOpenSocial('instagram')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#e1306c] transition hover:bg-pink-50"
        >
          <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] fill-none stroke-current" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnReddit}
          aria-label={m.share.shareOnReddit}
          onClick={() => onOpenSocial('reddit')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#ff4500] transition hover:bg-orange-50"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
            <circle cx="12" cy="12" r="10" />
            <circle cx="9.2" cy="11.5" r="1.2" fill="#fff" />
            <circle cx="14.8" cy="11.5" r="1.2" fill="#fff" />
            <path d="M8.8 14.8c1 1 2.2 1.3 3.2 1.3s2.2-.3 3.2-1.3" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnPinterest}
          aria-label={m.share.shareOnPinterest}
          onClick={() => onOpenSocial('pinterest')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#bd081c] transition hover:bg-red-50"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
            <path d="M12 2a10 10 0 0 0-3.65 19.31c-.05-.82-.09-2.08.02-2.97.1-.81.66-5.17.66-5.17s-.17-.34-.17-.84c0-.79.46-1.38 1.03-1.38.49 0 .72.36.72.8 0 .49-.31 1.22-.47 1.9-.14.57.28 1.03.84 1.03 1.01 0 1.79-1.06 1.79-2.6 0-1.36-.98-2.31-2.38-2.31-1.62 0-2.57 1.21-2.57 2.47 0 .49.19 1.01.42 1.3a.17.17 0 0 1 .04.16l-.16.64c-.03.11-.09.13-.2.08-.74-.34-1.2-1.43-1.2-2.3 0-1.87 1.36-3.59 3.92-3.59 2.06 0 3.66 1.47 3.66 3.43 0 2.04-1.29 3.69-3.08 3.69-.6 0-1.17-.31-1.36-.68l-.37 1.41c-.13.52-.49 1.16-.73 1.56A10 10 0 1 0 12 2z" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnLinkedIn}
          aria-label={m.share.shareOnLinkedIn}
          onClick={() => onOpenSocial('linkedin')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
            <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.03 13.05 12.7 13.15 12.46C13.42 11.8 14.03 11.12 15.07 11.12C16.41 11.12 17.06 12.14 17.06 13.64V19.5H20.44V13.02Z" />
          </svg>
        </button>

        <button
          type="button"
          title={m.share.shareOnFacebook}
          aria-label={m.share.shareOnFacebook}
          onClick={() => onOpenSocial('facebook')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#1877f2] transition hover:bg-blue-50"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
            <path d="M12 2a10 10 0 0 0-1.56 19.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 12 2z" />
          </svg>
        </button>
      </div>

      {/* Share URL Copy Box */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          readOnly
          value={shareUrl}
          aria-label="Share link URL"
          className="flex-1 truncate rounded-xl border border-black/14 bg-white px-3 py-2 text-xs text-neutral-700 outline-none"
        />
        <button
          type="button"
          onClick={onCopyLink}
          title={copied ? m.share.copied : m.share.copyLink}
          aria-label={m.share.copyLink}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/14 bg-white text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-600" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
