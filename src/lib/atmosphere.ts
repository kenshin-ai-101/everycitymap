/**
 * [INPUT]: 依赖 ./types 的 AtmosphereState/WeatherType，依赖浏览器 Intl.DateTimeFormat
 * [OUTPUT]: 对外提供 getCityClock、formatCityDate、computeSolarInfo、formatMinutesHHMM、MONTH_NAMES、WEATHER_OPTIONS 等
 * [POS]: lib 的时间与天象计算层，被 StudioWorkspace/HomeExperience/exportEngine 消费；本身语言无关，展示格式由调用方传入 locale
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { AtmosphereState, WeatherType } from './types';

export interface SolarInfo {
  sunriseMinutes: number;
  noonMinutes: number;
  sunsetMinutes: number;
  daylightMinutes: number;
  sunriseText: string;
  noonText: string;
  sunsetText: string;
  daylightText: string;
  /** Sun altitude in degrees (-90..90) */
  altitudeDeg: number;
  /** Sun azimuth in degrees (0..360, clockwise from North) */
  azimuthDeg: number;
  /** Normalized daylight phase: 'night' | 'dawn' | 'day' | 'golden' | 'dusk' */
  phase: 'night' | 'dawn' | 'day' | 'golden' | 'dusk';
}

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const WEATHER_OPTIONS: { id: WeatherType; label: string }[] = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'fog', label: 'Mist' },
  { id: 'snow', label: 'Snow' },
];

export function formatMinutesHHMM(totalMinutes: number): string {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDurationHM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/** Get current local time in minutes, date string, and UTC offset label for an IANA timezone or longitude fallback */
/**
 * 按界面语言格式化城市当地日期（与 getCityClock 的解析分离：解析恒用 en-GB，展示随 locale）。
 * Intl 不支持该时区时返回 null，由调用方回退到 getCityClock().dateText。
 */
export function formatCityDate(
  timezone: string,
  locale: string,
  now = new Date()
): string | null {
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(now);
  } catch {
    return null;
  }
}

export function getCityClock(timezone: string, lng = 0, now = new Date()): {
  minutes: number;
  timeText: string;
  dateText: string;
  utcOffsetText: string;
  month: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const hour = parseInt(get('hour'), 10) % 24;
    const minute = parseInt(get('minute'), 10);
    const minutes = hour * 60 + minute;

    const tzPart = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value;

    const utcOffsetText = normalizeUtcOffset(tzPart, lng);
    const monthIdx = MONTH_NAMES.findIndex(
      (m) => m.toLowerCase() === get('month').slice(0, 3).toLowerCase()
    );

    return {
      minutes,
      timeText: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      dateText: `${get('day')} ${get('month')} ${get('year')}`,
      utcOffsetText,
      month: monthIdx >= 0 ? monthIdx : now.getMonth(),
    };
  } catch {
    const offsetHours = Math.round(lng / 15);
    const localMs = now.getTime() + offsetHours * 3600 * 1000;
    const d = new Date(localMs);
    const hour = d.getUTCHours();
    const minute = d.getUTCMinutes();
    const sign = offsetHours >= 0 ? '+' : '-';
    return {
      minutes: hour * 60 + minute,
      timeText: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      dateText: `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
      utcOffsetText: `UTC${sign}${String(Math.abs(offsetHours)).padStart(2, '0')}:00`,
      month: d.getUTCMonth(),
    };
  }
}

function normalizeUtcOffset(raw: string | undefined, lng: number): string {
  if (!raw || raw === 'GMT' || raw === 'UTC') return 'UTC+00:00';
  const match = raw.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  if (match) {
    const sign = match[1];
    const hh = String(parseInt(match[2], 10)).padStart(2, '0');
    const mm = match[3] ? match[3] : '00';
    return `UTC${sign}${hh}:${mm}`;
  }
  const offsetHours = Math.round(lng / 15);
  const sign = offsetHours >= 0 ? '+' : '-';
  return `UTC${sign}${String(Math.abs(offsetHours)).padStart(2, '0')}:00`;
}

/** Approximate astronomical solar ephemeris (NOAA simplified equations) */
export function computeSolarInfo(
  lat: number,
  lng: number,
  month: number,
  localMinutes: number,
  timezone?: string
): SolarInfo {
  const dayOfYear = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349][
    Math.max(0, Math.min(11, Math.round(month)))
  ];
  const deg2rad = Math.PI / 180;
  const rad2deg = 180 / Math.PI;

  // Solar declination
  const declination = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
  const latRad = Math.max(-85, Math.min(85, lat)) * deg2rad;
  const decRad = declination * deg2rad;

  // Equation of time (minutes)
  const b = ((2 * Math.PI) / 365) * (dayOfYear - 81);
  const eqTime = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);

  // Estimate timezone offset in minutes
  let tzOffsetMin = Math.round(lng / 15) * 60;
  if (timezone) {
    try {
      const ref = new Date(Date.UTC(2026, month, 15, 12, 0));
      const tzPart = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        timeZoneName: 'shortOffset',
      })
        .formatToParts(ref)
        .find((p) => p.type === 'timeZoneName')?.value;
      const m = tzPart?.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
      if (m) {
        const s = m[1] === '-' ? -1 : 1;
        tzOffsetMin = s * (parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0));
      } else if (tzPart === 'GMT' || tzPart === 'UTC') {
        tzOffsetMin = 0;
      }
    } catch {
      // fallback to longitude estimate
    }
  }

  // Solar noon in local minutes
  const noonMinutes = 720 - 4 * lng - eqTime + tzOffsetMin;

  // Hour angle at sunrise/sunset (-0.833 deg refraction)
  const cosH =
    (Math.cos(90.833 * deg2rad) - Math.sin(latRad) * Math.sin(decRad)) /
    (Math.cos(latRad) * Math.cos(decRad));

  let halfDayMinutes = 360;
  if (cosH >= 1) {
    halfDayMinutes = 0; // polar night
  } else if (cosH <= -1) {
    halfDayMinutes = 720; // midnight sun
  } else {
    halfDayMinutes = Math.acos(cosH) * rad2deg * 4;
  }

  const sunriseMinutes = noonMinutes - halfDayMinutes;
  const sunsetMinutes = noonMinutes + halfDayMinutes;
  const daylightMinutes = halfDayMinutes * 2;

  // Sun altitude & azimuth at current localMinutes
  const trueSolarTime = localMinutes - noonMinutes; // minutes from solar noon
  const hourAngleDeg = trueSolarTime / 4; // 15 deg per hour
  const haRad = hourAngleDeg * deg2rad;

  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  const altitudeDeg = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * rad2deg;

  const cosAz =
    (Math.sin(decRad) - Math.sin(latRad) * sinAlt) /
    (Math.cos(latRad) * Math.cos(altitudeDeg * deg2rad) + 1e-6);
  let azimuthDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) * rad2deg;
  if (hourAngleDeg > 0) azimuthDeg = 360 - azimuthDeg;

  let phase: SolarInfo['phase'] = 'day';
  if (altitudeDeg < -6) phase = 'night';
  else if (altitudeDeg < 8 && trueSolarTime < 0) phase = 'dawn';
  else if (altitudeDeg < 12 && trueSolarTime >= 0) phase = 'golden';
  else if (altitudeDeg < 0) phase = 'dusk';

  return {
    sunriseMinutes,
    noonMinutes,
    sunsetMinutes,
    daylightMinutes,
    sunriseText: formatMinutesHHMM(sunriseMinutes),
    noonText: formatMinutesHHMM(noonMinutes),
    sunsetText: formatMinutesHHMM(sunsetMinutes),
    daylightText: formatDurationHM(daylightMinutes),
    altitudeDeg,
    azimuthDeg,
    phase,
  };
}

/** Returns subtle CSS atmospheric tint & MapLibre 3D light parameters */
export function getAtmosphereVisuals(
  atmosphere: AtmosphereState,
  solar: SolarInfo,
  isDarkTheme: boolean
): {
  overlayGradient: string;
  overlayOpacity: number;
  lightColor: string;
  lightIntensity: number;
  lightPosition: [number, number, number];
} {
  // Polar angle: 0 = straight overhead, 90 = horizon
  const polar = Math.max(18, Math.min(82, 90 - Math.max(4, solar.altitudeDeg)));
  const azimuthal = ((solar.azimuthDeg % 360) + 360) % 360;

  if (isDarkTheme) {
    return {
      overlayGradient:
        atmosphere.weather === 'fog'
          ? 'radial-gradient(circle at 50% 50%, rgba(160,185,210,0.08), rgba(14,22,36,0.28))'
          : 'none',
      overlayOpacity: atmosphere.weather === 'fog' ? 1 : 0,
      lightColor: '#d8e8ff',
      lightIntensity: 0.42,
      lightPosition: [1.3, azimuthal, polar],
    };
  }

  let overlayGradient = 'none';
  let overlayOpacity = 0;
  let lightColor = '#ffffff';
  let lightIntensity = 0.35;

  if (solar.phase === 'dawn') {
    overlayGradient =
      'linear-gradient(155deg, rgba(255, 174, 128, 0.16) 0%, rgba(186, 152, 210, 0.12) 100%)';
    overlayOpacity = 1;
    lightColor = '#ffd2b3';
    lightIntensity = 0.48;
  } else if (solar.phase === 'golden') {
    overlayGradient =
      'linear-gradient(210deg, rgba(255, 178, 86, 0.19) 0%, rgba(217, 120, 88, 0.11) 100%)';
    overlayOpacity = 1;
    lightColor = '#ffc987';
    lightIntensity = 0.52;
  } else if (solar.phase === 'dusk') {
    overlayGradient =
      'linear-gradient(180deg, rgba(64, 78, 138, 0.24) 0%, rgba(188, 114, 126, 0.16) 100%)';
    overlayOpacity = 1;
    lightColor = '#b4c2ef';
    lightIntensity = 0.45;
  } else if (solar.phase === 'night') {
    overlayGradient =
      'linear-gradient(180deg, rgba(16, 26, 52, 0.28) 0%, rgba(22, 34, 62, 0.22) 100%)';
    overlayOpacity = 1;
    lightColor = '#9cb6e8';
    lightIntensity = 0.42;
  }

  if (atmosphere.weather === 'fog') {
    overlayGradient =
      'radial-gradient(circle at 50% 45%, rgba(242,245,248,0.18) 0%, rgba(218,226,236,0.44) 100%)';
    overlayOpacity = 1;
  }

  return {
    overlayGradient,
    overlayOpacity,
    lightColor,
    lightIntensity,
    lightPosition: [1.35, azimuthal, polar],
  };
}
