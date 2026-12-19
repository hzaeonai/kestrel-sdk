import type {
  ClientSignals,
  Telemetry,
  TelemetryLevel,
  TrackClick,
  TrackPoint,
} from './types';
import { sampleTrack } from './utils';

export const MAX_TRACK_POINTS = 256;
/** The server rejects telemetry.clicks lists longer than 32 entries. */
export const MAX_TRACK_CLICKS = 32;

type NavigatorWithMemory = Navigator & { deviceMemory?: number };

/** Monotonic millisecond clock for behavioural timestamps. */
export function monotonicNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function safeTimezone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone.length > 0 ? zone : 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Collect non-invasive environment signals. It never reads page forms,
 * storage contents, user text or third-party state.
 *
 * `minimal` keeps only webdriver, language and timezone, as required by the
 * privacy-reduced telemetry profile.
 */
export function collectSignals(level: TelemetryLevel = 'full'): ClientSignals {
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithMemory) : undefined;
  const win = typeof window !== 'undefined' ? window : undefined;
  const scr = typeof screen !== 'undefined' ? screen : undefined;
  const language = typeof nav?.language === 'string' && nav.language ? nav.language : 'en-US';
  const timezone = safeTimezone();
  const webdriver = Boolean(nav?.webdriver);

  if (level === 'minimal') {
    return { webdriver, language, timezone };
  }

  const languages =
    nav && Array.isArray(nav.languages) && nav.languages.length > 0
      ? Array.from(nav.languages)
      : [language];

  const signals: ClientSignals = {
    webdriver,
    languages,
    language,
    platform: typeof nav?.platform === 'string' ? nav.platform : '',
    timezone,
  };

  if (typeof nav?.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)) {
    signals.hardwareConcurrency = nav.hardwareConcurrency;
  }
  if (typeof nav?.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)) {
    signals.deviceMemory = nav.deviceMemory;
  }
  if (typeof nav?.maxTouchPoints === 'number' && Number.isFinite(nav.maxTouchPoints)) {
    signals.touchPoints = nav.maxTouchPoints;
  }
  if (scr) {
    signals.screen = { w: scr.width, h: scr.height };
  }
  if (win) {
    signals.viewport = { w: win.innerWidth, h: win.innerHeight };
    if (typeof win.devicePixelRatio === 'number' && Number.isFinite(win.devicePixelRatio)) {
      signals.devicePixelRatio = win.devicePixelRatio;
    }
  }
  if (typeof nav?.cookieEnabled === 'boolean') {
    signals.cookieEnabled = nav.cookieEnabled;
  }

  return signals;
}

export interface TelemetryInput {
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  signals: ClientSignals;
  locale: string;
  /** Injectable clock for deterministic tests. */
  endTime?: number;
}

/** Build the track.v1 payload, down-sampling the pointer path to <= 256 points. */
export function buildTelemetry(input: TelemetryInput): Telemetry {
  const endTime = input.endTime ?? monotonicNow();
  const durationMs =
    input.startTime === null ? 0 : Math.max(0, Math.round(endTime - input.startTime));

  return {
    schema: 'track.v1',
    durationMs,
    pointer: sampleTrack(input.pointer, MAX_TRACK_POINTS).map((point) => ({ ...point })),
    clicks: input.clicks.slice(-MAX_TRACK_CLICKS).map((click) => ({ ...click })),
    signals: input.signals,
    locale: input.locale,
  };
}
