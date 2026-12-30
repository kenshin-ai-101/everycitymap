/**
 * [INPUT]: 依赖 @/lib/cities 的 CURATED_CITIES、@/lib/artworkz 的 searchPlacesWorldwide、./I18nProvider 与 @/lib/types
 * [OUTPUT]: 导出 CitySearchModal，提供策展城市浏览与全球在线地理编码搜索弹窗
 * [POS]: components 的全局选城弹窗，被 StudioWorkspace、HomeExperience 与城市目录页调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useState } from 'react';
import { Globe, Loader2, MapPin, Search, Sparkles, X } from 'lucide-react';
import { CURATED_CITIES } from '@/lib/cities';
import { searchPlacesWorldwide } from '@/lib/artworkz';
import { useI18n } from './I18nProvider';
import type { GeocoderResult } from '@/lib/types';

interface CitySearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (place: GeocoderResult) => void;
  isDark?: boolean;
}

export function CitySearchModal({
  open,
  onClose,
  onSelect,
  isDark = false,
}: CitySearchModalProps) {
  const { m, fmt } = useI18n();
  const [tab, setTab] = useState<'search' | 'recommended'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocoderResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchPlacesWorldwide(query);
        if (active) setResults(res);
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim() ? 220 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const recommended = CURATED_CITIES.filter((c) => c.spotlight || c.weight >= 4).slice(
    0,
    24
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.search.title}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-white/15 bg-[#151820] text-white'
            : 'border-black/10 bg-white text-neutral-950'
        }`}
      >
        <div className="flex items-start justify-between px-5 pt-5 pb-3">
          <div>
            <h2 className="font-serif text-lg font-bold tracking-tight">
              {m.search.title}
            </h2>
            <p className="mt-0.5 text-xs opacity-60">
              {m.search.footerHint}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 opacity-60 transition hover:bg-current/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pb-3">
          <div
            className={`inline-flex rounded-lg p-0.5 text-xs ${
              isDark ? 'bg-white/10' : 'bg-neutral-100'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`rounded-md px-3 py-1.5 font-medium transition ${
                tab === 'search'
                  ? isDark
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'bg-white text-neutral-950 shadow-xs'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              {m.common.searchWorldwide}
            </button>
            <button
              type="button"
              onClick={() => setTab('recommended')}
              className={`rounded-md px-3 py-1.5 font-medium transition ${
                tab === 'recommended'
                  ? isDark
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'bg-white text-neutral-950 shadow-xs'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              {m.search.curatedCities}
            </button>
          </div>
        </div>

        {tab === 'search' && (
          <div className="px-5 pb-3">
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                isDark
                  ? 'border-white/15 bg-white/5 focus-within:border-white/40'
                  : 'border-black/15 bg-neutral-50/70 focus-within:border-neutral-900'
              }`}
            >
              <Search className="h-4 w-4 shrink-0 opacity-50" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={m.search.placeholder}
                className="w-full bg-transparent text-sm outline-none placeholder:opacity-50"
              />
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin opacity-60" />}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {tab === 'search' ? (
            <div className="space-y-0.5">
              <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium opacity-50">
                {query.trim()
                  ? `${m.search.worldwideResults} (${results.length})`
                  : m.search.curatedCities}
              </div>
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2.5 text-left transition hover:bg-current/6"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.isCurated ? (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    ) : (
                      <Globe className="h-3.5 w-3.5 shrink-0 opacity-45" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {item.name}
                        {item.nativeName ? (
                          <span className="ml-1.5 opacity-55">
                            · {item.nativeName}
                          </span>
                        ) : null}
                      </div>
                      <div className="truncate text-[11px] opacity-55">
                        {[item.state, item.country].filter(Boolean).join(', ')}
                      </div>
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 text-[11px] font-medium opacity-50">
                    {m.common.studio}
                  </span>
                </button>
              ))}
              {!loading && results.length === 0 && (
                <div className="px-4 py-8 text-center text-xs opacity-60">
                  {fmt(m.search.noMatches, { query })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium opacity-50">
                {m.search.curatedCities}
              </div>
              {recommended.map((city) => (
                <button
                  key={city.slug}
                  type="button"
                  onClick={() => {
                    onSelect({
                      id: `curated-${city.slug}`,
                      name: city.name,
                      nativeName:
                        city.nativeName !== city.name ? city.nativeName : undefined,
                      country: city.country,
                      lat: city.lat,
                      lng: city.lng,
                      slug: city.slug,
                      isCurated: true,
                      timezone: city.timezone,
                    });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2.5 text-left transition hover:bg-current/6"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {city.name}
                        {city.nativeName !== city.name ? (
                          <span className="ml-1.5 opacity-55">
                            · {city.nativeName}
                          </span>
                        ) : null}
                      </div>
                      <div className="truncate text-[11px] opacity-55">
                        {city.country} · {city.tagline}
                      </div>
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 text-[11px] font-medium opacity-50">
                    {m.common.studio}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
