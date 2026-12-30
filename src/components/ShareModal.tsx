/**
 * [INPUT]: 依赖 @/lib/exportPackaging、@/lib/holidayFrames、@/lib/posterMockupRenderer、@/lib/shareCardRenderer、./ShareCardControls、./I18nProvider 与 @/lib/types
 * [OUTPUT]: 导出 ShareModal，生成带本地二维码、可选头像、实景装裱明信片底图与节日画框的分享卡片并支持链接复制/下载
 * [POS]: components 的作品分享弹窗，控件面板委派给 ShareCardControls，同时服务 StudioWorkspace 平面地图与 DeconstructView 3D 剖面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sparkles, Upload, X } from 'lucide-react';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import type { ShareCardStyleId } from '@/lib/holidayFrames';
import {
  renderPosterMockupCanvas,
  type FrameFinishId,
  type MockupSceneId,
} from '@/lib/posterMockupRenderer';
import { renderEditorialShareCardCanvas } from '@/lib/shareCardRenderer';
import type { ThemeId } from '@/lib/types';
import { useI18n } from './I18nProvider';
import {
  ShareSocialActionBar,
  ShareStyleControls,
  type ShareSocialPlatform,
} from './ShareCardControls';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  /** Sync canvas getter (flat map or WebGL canvas) */
  getCanvas?: () => HTMLCanvasElement | null;
  /** Optional async/high-res artwork snapshot provider (e.g. 3D city-section stack or Unfold grid) */
  getArtworkSource?: () =>
    | Promise<HTMLCanvasElement | HTMLImageElement | null>
    | HTMLCanvasElement
    | HTMLImageElement
    | null;
  citySlug: string;
  cityName: string;
  country: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  shareUrl: string;
  initialStyle?: ShareCardStyleId;
  initialHolidayGreeting?: string;
  artworkFit?: 'cover' | 'contain';
  artworkBg?: string;
  postDownloadBanner?: {
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null;
}

export function ShareModal(props: ShareModalProps) {
  if (!props.open) return null;
  const sessionKey = JSON.stringify([
    props.initialStyle ?? 'classic',
    props.initialHolidayGreeting ?? 'Merry Christmas 2026',
  ]);
  return <ShareModalSession key={sessionKey} {...props} />;
}

function ShareModalSession({
  onClose,
  getCanvas,
  getArtworkSource,
  citySlug,
  cityName,
  country,
  themeId,
  lat,
  lng,
  shareUrl,
  initialStyle = 'classic',
  initialHolidayGreeting = 'Merry Christmas 2026',
  artworkFit = 'cover',
  artworkBg = '#f5f7fa',
  postDownloadBanner = null,
}: ShareModalProps) {
  const { m, fmt } = useI18n();
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [decodedAvatar, setDecodedAvatar] = useState<{
    dataUrl: string;
    image: HTMLImageElement;
  } | null>(null);
  const avatarImg = decodedAvatar?.dataUrl === avatarDataUrl ? decodedAvatar.image : null;
  const [cardStyle, setCardStyle] = useState<ShareCardStyleId>(initialStyle);
  const [mockupScene, setMockupScene] = useState<MockupSceneId>('flat');
  const [mockupFinish, setMockupFinish] = useState<FrameFinishId>('black');
  const [holidayGreeting, setHolidayGreeting] = useState(initialHolidayGreeting);
  const [artworkSource, setArtworkSource] = useState<
    HTMLCanvasElement | HTMLImageElement | null
  >(null);
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const coordinatesText = useMemo(() => formatCoordinates(lat, lng), [lat, lng]);

  // Capture artwork snapshot once when modal opens
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const src = getArtworkSource
        ? await getArtworkSource()
        : getCanvas?.() ?? null;
      if (!cancelled) {
        setArtworkSource(src);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getArtworkSource, getCanvas]);

  // Decode uploaded local avatar image if present
  useEffect(() => {
    if (!avatarDataUrl) return;
    const img = new Image();
    img.onload = () => setDecodedAvatar({ dataUrl: avatarDataUrl, image: img });
    img.src = avatarDataUrl;
  }, [avatarDataUrl]);

  const renderedCard = useMemo(() => {
    if (!artworkSource) return null;
    const effectiveArtwork =
      mockupScene === 'flat'
        ? artworkSource
        : renderPosterMockupCanvas(artworkSource, {
            scene: mockupScene,
            finish: mockupFinish,
            heading: cityName,
            presetName: country || 'EveryCityMap',
            width: 1520,
            height: 1080,
          });
    const canvas = renderEditorialShareCardCanvas({
      artworkSource: effectiveArtwork,
      artworkFit: mockupScene === 'flat' ? artworkFit : 'cover',
      artworkBg,
      cityName,
      country,
      coordinatesText,
      showCoordinates,
      shareUrl,
      cardStyle,
      holidayGreeting,
      authorName,
      authorAvatarImg: avatarImg,
    });
    return { canvas, url: canvas.toDataURL('image/png') };
  }, [
    artworkSource,
    artworkFit,
    artworkBg,
    mockupScene,
    mockupFinish,
    cityName,
    country,
    coordinatesText,
    showCoordinates,
    shareUrl,
    cardStyle,
    holidayGreeting,
    authorName,
    avatarImg,
  ]);
  const cardUrl = renderedCard?.url ?? null;

  const exportCardBlob = async (): Promise<Blob | null> => {
    const c = renderedCard?.canvas;
    if (!c) return null;
    return await new Promise<Blob | null>((resolve) =>
      c.toBlob((b) => resolve(b), 'image/png')
    );
  };

  const handleSaveCard = async () => {
    const blob = await exportCardBlob();
    if (!blob) return;
    const styleSuffix = cardStyle === 'classic' ? '' : `-${cardStyle}`;
    triggerBlobDownload(
      blob,
      `everycitymap-${citySlug}-${themeId}${styleSuffix}-share-card.png`
    );
    setShareFeedback(m.share.feedbackSaved);
    setTimeout(() => setShareFeedback(null), 2400);
  };

  const handleShareImage = async () => {
    const blob = await exportCardBlob();
    if (!blob) return;
    const filename = `everycitymap-${citySlug}-${themeId}-share-card.png`;
    const file = new File([blob], filename, { type: 'image/png' });

    if (
      typeof navigator !== 'undefined' &&
      'share' in navigator &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: `${cityName} · EveryCityMap`,
          text: fmt(m.share.shareTextTemplate, { city: cityName }),
          url: shareUrl,
          files: [file],
        });
        setShareFeedback(m.share.feedbackShared);
        setTimeout(() => setShareFeedback(null), 2200);
        return;
      } catch {
        // user cancelled or unsupported — fall through to clipboard / download
      }
    }

    // Try copying PNG directly to clipboard
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        'write' in navigator.clipboard &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setShareFeedback(m.share.feedbackCopiedImg);
        setTimeout(() => setShareFeedback(null), 2600);
        return;
      }
    } catch {
      // fall back to saving the card PNG
    }

    triggerBlobDownload(blob, filename);
    setShareFeedback(m.share.feedbackReadyPng);
    setTimeout(() => setShareFeedback(null), 2400);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const shareText = fmt(m.share.shareTextTemplate, { city: cityName });
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);

  const openSocialIntent = async (platform: ShareSocialPlatform) => {
    if (platform === 'instagram') {
      await handleSaveCard();
      await handleCopyLink();
      setShareFeedback(m.share.feedbackInstagram);
      setTimeout(() => setShareFeedback(null), 2800);
      return;
    }
    const urls: Record<Exclude<typeof platform, 'instagram'>, string> = {
      x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      threads: `https://www.threads.net/intent/post?text=${encodedText}%20${encodedUrl}`,
      reddit: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
      pinterest: `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedText}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    };
    window.open(urls[platform], '_blank', 'noopener,noreferrer');
  };

  const avatarGradient =
    cardStyle === 'pure-gold' || cardStyle === 'ice-gold'
      ? 'radial-gradient(circle at 35% 30%, #fef08a 0%, #eab308 55%, #b45309 100%)'
      : cardStyle === 'berry-bell'
        ? 'radial-gradient(circle at 35% 30%, #fecdd3 0%, #e11d48 65%, #9f1239 100%)'
        : 'radial-gradient(circle at 35% 30%, #5eead4 0%, #10b981 55%, #0f766e 100%)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={m.share.title}
        className="w-full max-w-[920px] overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pb-3 pt-5">
          <h2 className="text-base font-bold tracking-tight text-neutral-950">
            {m.share.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Post-Download Status Banner (aligned to everycitymap.com post-download Share popup!) */}
        {postDownloadBanner && (
          <div className="mx-6 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-neutral-50/90 px-4 py-2.5 text-xs">
            <span className="font-medium text-neutral-800">
              {postDownloadBanner.message}
            </span>
            {postDownloadBanner.actionLabel && postDownloadBanner.onAction && (
              <button
                type="button"
                onClick={postDownloadBanner.onAction}
                className="inline-flex items-center gap-1 font-semibold text-neutral-950 underline decoration-neutral-400 underline-offset-4 transition hover:decoration-neutral-950"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{postDownloadBanner.actionLabel}</span>
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="grid grid-cols-1 gap-6 px-6 pb-6 pt-1 md:grid-cols-12">
          {/* Left Column: Live Editorial / Holiday Share Card Preview */}
          <div className="flex items-center justify-center md:col-span-7">
            <div className="relative flex aspect-[1600/1320] w-full items-center justify-center overflow-hidden rounded-xl border border-black/8 bg-neutral-100/70">
              {cardUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cardUrl}
                  alt={`${cityName} share card`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="h-5 w-5 animate-spin text-neutral-700" />
                  <span>{m.share.renderingCard}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Aligned Share Controls */}
          <div className="flex flex-col justify-between gap-3.5 md:col-span-5">
            <div className="space-y-3">
              {/* Show coordinates */}
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-neutral-800">
                <input
                  type="checkbox"
                  checked={showCoordinates}
                  onChange={(e) => setShowCoordinates(e.target.checked)}
                  className="h-4 w-4 rounded border-black/20 accent-neutral-950"
                />
                <span>{m.share.showCoordinates}</span>
              </label>

              {/* Divider + Add my avatar and name (works locally with zero sign-in!) */}
              <div className="border-t border-black/8 pt-3">
                <button
                  type="button"
                  onClick={() => setIdentityOpen((v) => !v)}
                  className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left transition hover:bg-neutral-50"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-black/10"
                    style={{ background: avatarDataUrl ? undefined : avatarGradient }}
                  >
                    {avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarDataUrl}
                        alt="Avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : authorName.trim() ? (
                      <span className="text-[11px] font-bold text-white">
                        {authorName.trim()[0].toUpperCase()}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs font-semibold text-neutral-900">
                    {authorName.trim()
                      ? fmt(m.share.signedAs, { name: authorName.trim() })
                      : m.share.addAvatarAndName}
                  </span>
                </button>
                <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">
                  {m.share.optionalNoSignIn}
                </p>

                {identityOpen && (
                  <div className="mt-2.5 space-y-2 rounded-xl border border-black/10 bg-neutral-50/80 p-2.5">
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder={m.share.namePlaceholder}
                      maxLength={36}
                      className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-black/12 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100"
                      >
                        <Upload className="h-3 w-3" />
                        <span>
                          {avatarDataUrl ? m.share.changeAvatar : m.share.uploadAvatar}
                        </span>
                      </button>
                      {(authorName || avatarDataUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthorName('');
                            setAvatarDataUrl(null);
                          }}
                          className="text-[11px] text-neutral-500 hover:text-neutral-900"
                        >
                          {m.common.clear}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <ShareStyleControls
                mockupScene={mockupScene}
                mockupFinish={mockupFinish}
                cardStyle={cardStyle}
                holidayGreeting={holidayGreeting}
                onChangeMockupScene={setMockupScene}
                onChangeMockupFinish={setMockupFinish}
                onChangeCardStyle={setCardStyle}
                onChangeHolidayGreeting={setHolidayGreeting}
              />
            </div>

            <ShareSocialActionBar
              disabled={!cardUrl}
              shareUrl={shareUrl}
              copied={copied}
              shareFeedback={shareFeedback}
              onShareImage={() => void handleShareImage()}
              onSaveCard={() => void handleSaveCard()}
              onOpenSocial={(platform) => void openSocialIntent(platform)}
              onCopyLink={() => void handleCopyLink()}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
