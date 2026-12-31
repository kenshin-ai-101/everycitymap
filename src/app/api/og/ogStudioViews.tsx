/**
 * [INPUT]: 依赖 @/lib/ogCardModel 的 OgCardModel 与 ./ogCardViews 的 renderMiniMapSvg
 * [OUTPUT]: 对外提供 renderRibbonOgCard、renderCompareOgCard、renderCalculatorOgCard 与 renderDeconstructOgCard（Satori 1200×630 工坊与工具专属 OG 卡片视图）
 * [POS]: app/api/og 的工坊/工具专属 OG 渲染子模块，承载多主题色带、分屏对比、打印计算器与 3D 地形沙盘卡片，避免 route.tsx 膨胀
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { OgCardModel } from '@/lib/ogCardModel';
import { renderMiniMapSvg } from './ogCardViews';

export function renderRibbonOgCard(model: OgCardModel) {
  const bands = model.ribbonBands!;
  const dark = Boolean(model.ribbonDarkFrame);
  const matBg = dark ? '#0d1117' : '#faf8f4';
  const ink = dark ? '#f4f6fb' : '#14171c';
  const muted = dark ? 'rgba(244,246,251,0.62)' : 'rgba(20,23,28,0.58)';
  const seamCol = dark ? 'rgba(255,255,255,0.45)' : 'rgba(250,248,244,0.92)';
  const borderCol = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';
  const bandW = Math.floor(1088 / bands.length);

  return (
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
  );
}

export function renderCompareOgCard(model: OgCardModel) {
  const cmp = model.compare!;
  const dark = cmp.leftCity.isDarkUi && cmp.rightCity.isDarkUi;
  const matBg = dark ? '#0d1118' : '#faf8f4';
  const ink = dark ? '#f4f6fb' : '#14171c';
  const muted = dark ? 'rgba(244,246,251,0.62)' : 'rgba(20,23,28,0.58)';
  const borderCol = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';
  const totalW = 1088;
  const frameH = 392;
  const leftW = Math.round((totalW * cmp.splitPct) / 100);
  const rightW = totalW - leftW;

  return (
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
        <div style={{ fontSize: 15, letterSpacing: 4, fontWeight: 700, color: muted }}>
          {model.badge}
        </div>
        <div style={{ fontSize: 15, letterSpacing: 2, color: muted }}>EVERYCITYMAP.COM</div>
      </div>

      <div
        style={{
          position: 'relative',
          display: 'flex',
          width: totalW + 4,
          height: frameH + 4,
          border: `2px solid ${borderCol}`,
          overflow: 'hidden',
          marginTop: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', width: leftW, height: frameH, overflow: 'hidden' }}>
          {renderMiniMapSvg(cmp.leftCity, leftW, frameH)}
        </div>
        <div style={{ display: 'flex', width: rightW, height: frameH, overflow: 'hidden' }}>
          {renderMiniMapSvg(cmp.rightCity, rightW, frameH)}
        </div>

        {/* Curtain divider line & centered handle */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: leftW - 2,
            width: 4,
            backgroundColor: '#ffffff',
            boxShadow: '0 0 12px rgba(0,0,0,0.45)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 170,
            left: leftW - 26,
            width: 52,
            height: 52,
            borderRadius: 999,
            backgroundColor: '#11151d',
            border: '3px solid #ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
          }}
        >
          <div style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: '#ffffff' }} />
          <div style={{ width: 3, height: 18, borderRadius: 2, backgroundColor: '#ffffff' }} />
        </div>

        {/* Left & right side badges */}
        <div
          style={{
            position: 'absolute',
            bottom: 18,
            left: 18,
            display: 'flex',
            padding: '7px 16px',
            borderRadius: 999,
            backgroundColor: 'rgba(13,17,24,0.82)',
            border: '1.5px solid rgba(255,255,255,0.22)',
            color: '#ffffff',
            fontSize: 14,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          {cmp.leftBadge}
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: 18,
            right: 18,
            display: 'flex',
            padding: '7px 16px',
            borderRadius: 999,
            backgroundColor: 'rgba(13,17,24,0.82)',
            border: '1.5px solid rgba(255,255,255,0.22)',
            color: '#ffffff',
            fontSize: 14,
            fontWeight: 700,
            letterSpacing: 2,
          }}
        >
          {cmp.rightBadge}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, letterSpacing: 6 }}>
          {model.headline}
        </div>
        <div style={{ display: 'flex', fontSize: 14, letterSpacing: 2, color: muted }}>
          {model.subtitle}
        </div>
      </div>
    </div>
  );
}

export function renderCalculatorOgCard(model: OgCardModel) {
  const specs = [
    { label: '18 × 24 in', px: '5,400 × 7,200 px', dpi: '300 DPI' },
    { label: 'A2 ISO', px: '4,961 × 7,016 px', dpi: '300 DPI' },
    { label: '50 × 70 cm', px: '5,906 × 8,268 px', dpi: '300 DPI' },
  ];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        backgroundColor: '#faf8f4',
        color: '#14171c',
        padding: '44px 54px',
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
          width: 630,
          height: 542,
          paddingRight: 28,
        }}
      >
        <div style={{ fontSize: 15, letterSpacing: 4, fontWeight: 700, color: 'rgba(20,23,28,0.58)' }}>
          {model.badge}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: 1, lineHeight: 1.08 }}>
            {model.headline}
          </div>
          <div
            style={{
              width: 96,
              height: 2,
              backgroundColor: '#14171c',
              marginTop: 20,
              marginBottom: 18,
            }}
          />
          <div style={{ fontSize: 20, color: 'rgba(20,23,28,0.66)', lineHeight: 1.45 }}>
            {model.subtitle}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {specs.map((row) => (
            <div
              key={row.label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 16px',
                borderRadius: 12,
                backgroundColor: '#ffffff',
                border: '1.5px solid rgba(15,23,42,0.12)',
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 700 }}>{row.label}</div>
              <div style={{ fontSize: 15, color: 'rgba(20,23,28,0.72)' }}>{row.px}</div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: 1.5,
                  padding: '4px 10px',
                  borderRadius: 999,
                  backgroundColor: '#14171c',
                  color: '#ffffff',
                }}
              >
                {row.dpi}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right side prepress framed specimen with 3mm bleed markers */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: 448,
          height: 542,
          backgroundColor: '#ffffff',
          border: '2px dashed rgba(15,23,42,0.28)',
          padding: 28,
        }}
      >
        <div
          style={{
            display: 'flex',
            width: 376,
            height: 416,
            border: '2px solid #14171c',
            overflow: 'hidden',
          }}
        >
          {renderMiniMapSvg(model.primaryCity, 376, 416)}
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            width: 376,
            marginTop: 18,
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: 2,
            color: 'rgba(20,23,28,0.68)',
          }}
        >
          <div>3MM BLEED · TRIMBOX</div>
          <div>EVERYCITYMAP.COM</div>
        </div>
      </div>
    </div>
  );
}

export function renderDeconstructOgCard(model: OgCardModel) {
  const dec = model.deconstruct!;
  const city = dec.city;
  const dark = city.isDarkUi;
  const matBg = dark ? '#0c1017' : '#f7f5f0';
  const borderCol = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';
  const strokeCol = dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.28)';
  const count = dec.layerColors.length;
  const baseY = 428;
  const stepY = Math.round(288 / Math.max(1, count - 1));
  const isCircle = dec.mask === 'circle';

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        backgroundColor: matBg,
        color: city.palette.ink,
        padding: '44px 54px',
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
          width: 600,
          height: 542,
          paddingRight: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {city.swatches.map((hex, idx) => (
              <div
                key={idx}
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 999,
                  backgroundColor: hex,
                  border: `1.5px solid ${borderCol}`,
                }}
              />
            ))}
          </div>
          <div
            style={{
              fontSize: 14,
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
              lineHeight: 1.06,
            }}
          >
            {model.headline}
          </div>
          <div
            style={{
              width: 96,
              height: 2,
              backgroundColor: city.palette.roadMotorway,
              marginTop: 20,
              marginBottom: 16,
            }}
          />
          <div style={{ fontSize: 18, color: city.palette.mutedInk, letterSpacing: 1 }}>
            {model.subtitle}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            {[
              dec.layoutLabel.toUpperCase(),
              `${dec.layerCount} LAYERS`,
              `${dec.mask.toUpperCase()} CUT`,
              '300 DPI PDF',
            ].map((tag) => (
              <div
                key={tag}
                style={{
                  display: 'flex',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: 1.4,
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
          <div style={{ fontSize: 14, letterSpacing: 3, color: city.palette.mutedInk }}>
            EVERYCITYMAP.COM · 3D RELIEF DIORAMA STUDIO
          </div>
        </div>
      </div>

      {/* Isometric 3D stacked city section plates */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 472,
          height: 542,
          borderRadius: 20,
          backgroundColor: dark ? '#121823' : '#ffffff',
          border: `2px solid ${borderCol}`,
        }}
      >
        <svg width="450" height="516" viewBox="0 0 450 516" xmlns="http://www.w3.org/2000/svg">
          {/* Studio plinth contact shadow */}
          <ellipse
            cx="225"
            cy="462"
            rx="148"
            ry="32"
            fill={dark ? 'rgba(0,0,0,0.55)' : 'rgba(15,23,42,0.12)'}
          />
          {dec.layerColors.map((col, idx) => {
            const cy = baseY - idx * stepY;
            const isTop = idx === count - 1;
            const fillOpacity = isTop ? 0.96 : 0.86;
            const sideCol = idx % 2 === 0 ? city.palette.buildingFill : city.palette.water;
            return isCircle ? (
              <g key={`layer-${idx}`}>
                <ellipse
                  cx="225"
                  cy={cy + 9}
                  rx="132"
                  ry="48"
                  fill={sideCol}
                  opacity={0.42}
                />
                <ellipse
                  cx="225"
                  cy={cy}
                  rx="132"
                  ry="48"
                  fill={col}
                  fillOpacity={fillOpacity}
                  stroke={strokeCol}
                  strokeWidth={isTop ? 2 : 1.4}
                />
              </g>
            ) : (
              <g key={`layer-${idx}`}>
                <polygon
                  points={`225,${cy - 54} 365,${cy} 225,${cy + 54} 85,${cy}`}
                  fill={col}
                  fillOpacity={fillOpacity}
                  stroke={strokeCol}
                  strokeWidth={isTop ? 2 : 1.4}
                />
                <polygon
                  points={`85,${cy} 225,${cy + 54} 225,${cy + 64} 85,${cy + 10}`}
                  fill={sideCol}
                  opacity={0.55}
                />
                <polygon
                  points={`365,${cy} 225,${cy + 54} 225,${cy + 64} 365,${cy + 10}`}
                  fill={city.palette.ink}
                  opacity={0.22}
                />
              </g>
            );
          })}
          {/* Top-layer crisp expressway accent line */}
          <path
            d={`M 148 ${baseY - (count - 1) * stepY + 6} Q 225 ${baseY - (count - 1) * stepY - 22}, 302 ${baseY - (count - 1) * stepY + 4}`}
            fill="none"
            stroke={city.palette.roadMotorway}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
