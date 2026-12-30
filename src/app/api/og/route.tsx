/**
 * [INPUT]: 依赖 next/og 的 ImageResponse、@/lib/apiGuard 的边缘缓存与限流器、@/lib/ogCardModel 的卡片数据与确定性矢量城图模型
 * [OUTPUT]: 对外提供 GET 处理器，在边缘生成 1200×630 PNG 社交分享 OG 大图（支持品牌主卡、65 城/Studio 单城主题卡与三城三联挂画卡）
 * [POS]: app/api/og 动态社交分享图路由，供全站 OpenGraph / Twitter Card 消费，带 CDN 7 天缓存与滑动窗口限流
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { ImageResponse } from 'next/og';
import {
  EDGE_CACHE_POLICIES,
  SlidingWindowRateLimiter,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  resolveClientIp,
} from '@/lib/apiGuard';
import {
  generateDeterministicCityArt,
  resolveOgCardModel,
  type OgCardCityItem,
} from '@/lib/ogCardModel';

const ogLimiter = new SlidingWindowRateLimiter(120, 60_000);

function renderMiniMapSvg(city: OgCardCityItem, width: number, height: number) {
  const art = generateDeterministicCityArt(city.slug);
  const isNeon = city.themeId === 'cyberpunk' || city.themeId === 'midnight';
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 400 400"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="0" y="0" width="400" height="400" fill={city.palette.background} />
      <path d={art.waterPath} fill={city.palette.water} />
      {art.parkPaths.map((d, idx) => (
        <path key={`p-${idx}`} d={d} fill={city.palette.park} opacity={0.85} />
      ))}
      {art.blocks.map((b, idx) => (
        <rect
          key={`b-${idx}`}
          x={b.x}
          y={b.y}
          width={b.w}
          height={b.h}
          fill={city.palette.buildingFill}
          opacity={0.78}
        />
      ))}
      {art.minorRoads.map(([x1, y1, x2, y2], idx) => (
        <line
          key={`mr-${idx}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={city.palette.roadMinor}
          strokeWidth={1.1}
          opacity={0.62}
        />
      ))}
      {art.primaryRoads.map(([x1, y1, x2, y2], idx) => (
        <line
          key={`pr-${idx}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={city.palette.roadPrimary}
          strokeWidth={2.8}
          opacity={0.88}
        />
      ))}
      {isNeon && (
        <path
          d={art.motorwayPath}
          fill="none"
          stroke={city.palette.roadMotorway}
          strokeWidth={11}
          opacity={0.34}
        />
      )}
      <path
        d={art.motorwayPath}
        fill="none"
        stroke={city.palette.roadMotorway}
        strokeWidth={4.6}
      />
      {isNeon && (
        <path d={art.motorwayPath} fill="none" stroke="#ffffff" strokeWidth={1.4} opacity={0.78} />
      )}
    </svg>
  );
}

export async function GET(request: Request) {
  const ip = resolveClientIp(request);
  const rl = ogLimiter.check(ip);
  if (!rl.allowed) return createRateLimitedResponse(rl);

  const { searchParams } = new URL(request.url);
  const model = resolveOgCardModel({
    city: searchParams.get('city'),
    theme: searchParams.get('theme'),
    mode: searchParams.get('mode'),
    cities: searchParams.get('cities'),
    themes: searchParams.get('themes'),
    mat: searchParams.get('mat'),
    title: searchParams.get('title'),
  });

  const headers = buildEdgeCacheHeaders(
    EDGE_CACHE_POLICIES.ogCard,
    buildRateLimitHeaders(rl)
  );

  if (model.variant === 'ribbon' && model.ribbonBands) {
    const dark = Boolean(model.ribbonDarkFrame);
    const matBg = dark ? '#0d1117' : '#faf8f4';
    const ink = dark ? '#f4f6fb' : '#14171c';
    const muted = dark ? 'rgba(244,246,251,0.62)' : 'rgba(20,23,28,0.58)';
    const seamCol = dark ? 'rgba(255,255,255,0.45)' : 'rgba(250,248,244,0.92)';
    const borderCol = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';
    const bands = model.ribbonBands;
    const bandW = Math.floor(1088 / bands.length);

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: matBg,
            color: ink,
            padding: '34px 54px 32px',
            fontFamily: 'serif',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {bands.map((b, idx) => (
                  <div
                    key={`${b.themeId}-${idx}`}
                    style={{
                      width: 24,
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: b.swatches[2] || b.palette.roadMotorway,
                    }}
                  />
                ))}
              </div>
              <div style={{ fontSize: 15, letterSpacing: 4, fontWeight: 700, color: muted }}>
                {model.badge}
              </div>
            </div>
            <div style={{ fontSize: 15, letterSpacing: 2, color: muted }}>EVERYCITYMAP.COM</div>
          </div>

          <div
            style={{
              display: 'flex',
              width: 1092,
              height: 396,
              border: `2px solid ${borderCol}`,
              overflow: 'hidden',
              marginTop: 12,
              marginBottom: 14,
            }}
          >
            {bands.map((b, idx) => (
              <div
                key={`band-${b.themeId}-${idx}`}
                style={{
                  display: 'flex',
                  width: idx === bands.length - 1 ? 1088 - bandW * (bands.length - 1) : bandW,
                  height: 392,
                  overflow: 'hidden',
                  borderRight: idx < bands.length - 1 ? `2px solid ${seamCol}` : 'none',
                }}
              >
                {renderMiniMapSvg(b, bandW, 392)}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, letterSpacing: 8 }}>
              {model.headline}
            </div>
            <div style={{ display: 'flex', fontSize: 14, letterSpacing: 2, color: muted }}>
              {model.subtitle}
            </div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers }
    );
  }

  if (model.variant === 'triptych' && model.triptychCities) {
    const dark = model.primaryCity.isDarkUi;
    const matBg = dark ? '#0d1117' : '#faf8f4';
    const ink = dark ? '#f4f6fb' : '#14171c';
    const muted = dark ? 'rgba(244,246,251,0.62)' : 'rgba(20,23,28,0.58)';
    const borderCol = dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: matBg,
            color: ink,
            padding: '40px 54px 36px',
            fontFamily: 'serif',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 16, letterSpacing: 4, fontWeight: 700, color: muted }}>
              {model.badge}
            </div>
            <div style={{ fontSize: 15, letterSpacing: 2, color: muted }}>EVERYCITYMAP.COM</div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: 6,
              marginTop: 6,
              marginBottom: 14,
            }}
          >
            {model.headline}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 28 }}>
            {model.triptychCities.map((c, idx) => (
              <div
                key={`${c.slug}-${idx}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  width: 344,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    width: 344,
                    height: 312,
                    border: `2px solid ${borderCol}`,
                    overflow: 'hidden',
                  }}
                >
                  {renderMiniMapSvg(c, 344, 312)}
                </div>
                <div
                  style={{
                    display: 'flex',
                    fontSize: 22,
                    fontWeight: 700,
                    letterSpacing: 3,
                    marginTop: 14,
                  }}
                >
                  {c.name.toUpperCase()}
                </div>
                <div style={{ display: 'flex', fontSize: 13, color: muted, marginTop: 4 }}>
                  {c.coordinatesText}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              fontSize: 14,
              letterSpacing: 3,
              color: muted,
              marginTop: 8,
            }}
          >
            {model.subtitle}
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers }
    );
  }

  if (model.variant === 'city') {
    const city = model.primaryCity;
    const matBg = city.isDarkUi ? '#0d1118' : '#faf8f4';
    const borderCol = city.isDarkUi ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            backgroundColor: matBg,
            color: city.palette.ink,
            padding: '44px 52px',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontFamily: 'serif',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: 556,
              height: 542,
              paddingRight: 28,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {city.swatches.map((hex, idx) => (
                  <div
                    key={idx}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 999,
                      backgroundColor: hex,
                      border: `1.5px solid ${borderCol}`,
                    }}
                  />
                ))}
              </div>
              <div
                style={{
                  fontSize: 15,
                  letterSpacing: 3,
                  fontWeight: 700,
                  color: city.palette.mutedInk,
                }}
              >
                {model.badge}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  fontSize: city.name.length > 12 ? 54 : 68,
                  fontWeight: 700,
                  letterSpacing: 4,
                  lineHeight: 1.08,
                }}
              >
                {city.name.toUpperCase()}
              </div>
              <div
                style={{
                  width: 96,
                  height: 2,
                  backgroundColor: city.palette.roadMotorway,
                  marginTop: 22,
                  marginBottom: 18,
                }}
              />
              <div style={{ fontSize: 22, color: city.palette.mutedInk, letterSpacing: 1 }}>
                {model.subtitle}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                {['8K PNG', 'VECTOR SVG', '300 DPI PDF', '3D RELIEF'].map((tag) => (
                  <div
                    key={tag}
                    style={{
                      display: 'flex',
                      fontSize: 12,
                      fontWeight: 700,
                      letterSpacing: 1.5,
                      padding: '6px 12px',
                      borderRadius: 999,
                      border: `1.5px solid ${borderCol}`,
                      color: city.palette.ink,
                    }}
                  >
                    {tag}
                  </div>
                ))}
              </div>
              <div
                style={{
                  fontSize: 14,
                  letterSpacing: 3,
                  color: city.palette.mutedInk,
                  marginTop: 6,
                }}
              >
                EVERYCITYMAP.COM · ARCHIVAL MAP STUDIO
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              width: 520,
              height: 542,
              padding: 16,
              backgroundColor: city.isDarkUi ? '#141923' : '#ffffff',
              border: `2px solid ${borderCol}`,
              boxShadow: '0 22px 48px rgba(15,23,42,0.18)',
            }}
          >
            <div style={{ display: 'flex', width: 484, height: 506, overflow: 'hidden' }}>
              {renderMiniMapSvg(city, 484, 506)}
            </div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, headers }
    );
  }

  // Brand flagship OG card (homepage & directory)
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: '#0e1218',
          color: '#f7f5f0',
          padding: '48px 56px',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: 'serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: 620,
            height: 534,
          }}
        >
          <div style={{ fontSize: 16, letterSpacing: 4, color: 'rgba(247,245,240,0.62)' }}>
            {model.badge}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: 2, lineHeight: 1.05 }}>
              {model.headline}
            </div>
            <div
              style={{
                fontSize: 25,
                color: 'rgba(247,245,240,0.78)',
                marginTop: 22,
                lineHeight: 1.4,
              }}
            >
              {model.subtitle}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {model.brandRibbonSwatches.map((sw) => (
                <div
                  key={sw.id}
                  style={{
                    width: 28,
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: sw.road,
                  }}
                />
              ))}
            </div>
            <div style={{ fontSize: 15, letterSpacing: 3, color: 'rgba(247,245,240,0.58)' }}>
              EVERYCITYMAP.COM
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            width: 444,
            height: 534,
            borderRadius: 16,
            overflow: 'hidden',
            border: '2px solid rgba(255,255,255,0.16)',
          }}
        >
          {model.brandRibbonSwatches.map((sw) => (
            <div
              key={sw.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                width: 74,
                height: 534,
                backgroundColor: sw.bg,
                borderRight: '1.5px solid rgba(255,255,255,0.22)',
                padding: '28px 10px',
              }}
            >
              <div style={{ width: '100%', height: 6, backgroundColor: sw.road, opacity: 0.9 }} />
              <div style={{ width: '100%', height: 96, backgroundColor: sw.water, opacity: 0.85 }} />
              <div style={{ width: '100%', height: 4, backgroundColor: sw.road, opacity: 0.7 }} />
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers }
  );
}
