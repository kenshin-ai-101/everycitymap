/**
 * [INPUT]: 依赖 @/lib/exportPackaging 的 formatCoordinates / triggerBlobDownload、@/lib/holidayFrames、@/lib/posterMockupRenderer、@/lib/shareCardRenderer、./I18nProvider 与 @/lib/types
 * [OUTPUT]: 导出 ShareModal，生成带本地二维码、可选头像、实景装裱明信片底图与节日画框的分享卡片并支持链接复制/下载
 * [POS]: components 的作品分享弹窗，同时服务 StudioWorkspace 平面地图与 DeconstructView 3D 剖面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Frame,
  Loader2,
  Share2,
  Sparkles,
  TreePine,
  Upload,
  X,
} from 'lucide-react';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import {
  HOLIDAY_THEME_LIST,
  type ShareCardStyleId,
} from '@/lib/holidayFrames';
import {
  FRAME_STYLES,
  renderPosterMockupCanvas,
  type FrameFinishId,
  type MockupSceneId,
} from '@/lib/posterMockupRenderer';
import { renderEditorialShareCardCanvas } from '@/lib/shareCardRenderer';
import { useI18n } from './I18nProvider';
import type { ThemeId } from '@/lib/types';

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

  const openSocialIntent = async (
    platform: 'x' | 'threads' | 'instagram' | 'reddit' | 'pinterest' | 'linkedin' | 'facebook'
  ) => {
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
                      onClick={() => setMockupScene(id)}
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
                        onClick={() => setMockupFinish(id)}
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

              {/* Holiday card style box (1:1 aligned to 01_ref_dec_share.png!) */}
              <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-b from-emerald-50/45 to-teal-50/20 p-3">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
                    <TreePine className="h-3.5 w-3.5 text-emerald-700" />
                    <span>{m.share.holidayCardStyle}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCardStyle('classic')}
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
                        onClick={() => setCardStyle(ht.id)}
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
                      onChange={(e) => setHolidayGreeting(e.target.value)}
                      placeholder="Merry Christmas 2026"
                      maxLength={48}
                      className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-600"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons + Social Quick Share + Link Copy */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={!cardUrl}
                onClick={() => void handleShareImage()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-black/14 bg-white py-2.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{m.share.shareImage}</span>
              </button>

              <button
                type="button"
                disabled={!cardUrl}
                onClick={() => void handleSaveCard()}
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

              {/* 7 Social Quick-Share Icons (X, Threads, Instagram, Reddit, Pinterest, LinkedIn, Facebook) */}
              <div className="flex flex-wrap items-center gap-3 px-0.5 py-1">
                {/* X */}
                <button
                  type="button"
                  title={m.share.shareOnX}
                  aria-label={m.share.shareOnX}
                  onClick={() => void openSocialIntent('x')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </button>

                {/* Threads */}
                <button
                  type="button"
                  title={m.share.shareOnThreads}
                  aria-label={m.share.shareOnThreads}
                  onClick={() => void openSocialIntent('threads')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
                >
                  <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] fill-none stroke-current" strokeWidth="1.9">
                    <path d="M19 12a7 7 0 1 0-3.2 5.9" strokeLinecap="round" />
                    <path d="M15.5 11.8c0-2-1.4-3.3-3.4-3.3-1.9 0-3.4 1.3-3.4 3.4 0 2.1 1.4 3.5 3.4 3.5 1.8 0 3.2-1.1 3.4-3.1v-2.2c0-2.5-1.5-4.3-4.1-4.3" strokeLinecap="round" />
                  </svg>
                </button>

                {/* Instagram */}
                <button
                  type="button"
                  title={m.share.shareOnInstagram}
                  aria-label={m.share.shareOnInstagram}
                  onClick={() => void openSocialIntent('instagram')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#e1306c] transition hover:bg-pink-50"
                >
                  <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] fill-none stroke-current" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                </button>

                {/* Reddit */}
                <button
                  type="button"
                  title={m.share.shareOnReddit}
                  aria-label={m.share.shareOnReddit}
                  onClick={() => void openSocialIntent('reddit')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#ff4500] transition hover:bg-orange-50"
                >
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
                    <circle cx="12" cy="12" r="10" />
                    <circle cx="9.2" cy="11.5" r="1.2" fill="#fff" />
                    <circle cx="14.8" cy="11.5" r="1.2" fill="#fff" />
                    <path d="M8.8 14.8c1 1 2.2 1.3 3.2 1.3s2.2-.3 3.2-1.3" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
                  </svg>
                </button>

                {/* Pinterest */}
                <button
                  type="button"
                  title={m.share.shareOnPinterest}
                  aria-label={m.share.shareOnPinterest}
                  onClick={() => void openSocialIntent('pinterest')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#bd081c] transition hover:bg-red-50"
                >
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current">
                    <path d="M12 2a10 10 0 0 0-3.65 19.31c-.05-.82-.09-2.08.02-2.97.1-.81.66-5.17.66-5.17s-.17-.34-.17-.84c0-.79.46-1.38 1.03-1.38.49 0 .72.36.72.8 0 .49-.31 1.22-.47 1.9-.14.57.28 1.03.84 1.03 1.01 0 1.79-1.06 1.79-2.6 0-1.36-.98-2.31-2.38-2.31-1.62 0-2.57 1.21-2.57 2.47 0 .49.19 1.01.42 1.3a.17.17 0 0 1 .04.16l-.16.64c-.03.11-.09.13-.2.08-.74-.34-1.2-1.43-1.2-2.3 0-1.87 1.36-3.59 3.92-3.59 2.06 0 3.66 1.47 3.66 3.43 0 2.04-1.29 3.69-3.08 3.69-.6 0-1.17-.31-1.36-.68l-.37 1.41c-.13.52-.49 1.16-.73 1.56A10 10 0 1 0 12 2z" />
                  </svg>
                </button>

                {/* LinkedIn */}
                <button
                  type="button"
                  title={m.share.shareOnLinkedIn}
                  aria-label={m.share.shareOnLinkedIn}
                  onClick={() => void openSocialIntent('linkedin')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-900 transition hover:bg-neutral-100"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.03 13.05 12.7 13.15 12.46C13.42 11.8 14.03 11.12 15.07 11.12C16.41 11.12 17.06 12.14 17.06 13.64V19.5H20.44V13.02Z" />
                  </svg>
                </button>

                {/* Facebook */}
                <button
                  type="button"
                  title={m.share.shareOnFacebook}
                  aria-label={m.share.shareOnFacebook}
                  onClick={() => void openSocialIntent('facebook')}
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
                  onClick={() => void handleCopyLink()}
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
          </div>
        </div>
      </div>
    </div>
  );
}
