/**
 * Behavioural telemetry for `POST /v1/verify` (`track.v1`): monotonic duration,
 * down-sampled pointer path, recent clicks and non-invasive environment signals.
 * Nothing here reads form values, page text, storage or third-party state.
 */
import type {
  ClientSignals,
  Telemetry,
  TelemetryLevel,
  TrackClick,
  TrackPoint,
} from './types';
import { sampleTrack } from './utils';

/** Maximum pointer samples kept in a verify payload (server-side cap). */
export const MAX_TRACK_POINTS = 256;
/**
 * The server rejects telemetry.clicks lists longer than 32 entries. The
 * builder keeps the latest entries so recent interaction attempts survive.
 */
export const MAX_TRACK_CLICKS = 32;

// Safari exposes `deviceMemory` as a non-standard navigator property.
type NavigatorWithMemory = Navigator & { deviceMemory?: number };

/**
 * Monotonic millisecond clock for behavioural timestamps; `Date.now()` is the
 * fallback only where `performance.now()` is unavailable.
 */
export function monotonicNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/** IANA timezone name, or `UTC` when `Intl` throws or returns an empty string. */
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
  if (win) {
    const hints = collectAutomationHints(win);
    if (hints.length > 0) {
      signals.automationHints = hints;
    }
  }

  return signals;
}

/**
 * Observe a small, fixed set of well-known automation helpers without reading
 * forms, storage, page text or arbitrary values. Returns stable category names
 * (never raw property values) and is deliberately optional: regular browsers,
 * privacy extensions and stealth-patched automation may expose none of these.
 */
function collectAutomationHints(win: Window): string[] {
  const hints: string[] = [];
  try {
    const scope = win as unknown as Record<string, unknown>;
    if (scope.__playwright__binding__ || scope.__pw_manual || scope.__playwright__) {
      hints.push('playwright');
    }
    if (
      scope.__webdriver_evaluate ||
      scope.__selenium_unwrapped ||
      scope.__fxdriver_evaluate ||
      scope.__driver_evaluate
    ) {
      hints.push('webdriver-globals');
    }
    if (scope.callPhantom || scope._phantom || scope.__nightmare) {
      hints.push('phantom-nightmare');
    }
    if (Object.keys(scope).some((key) => key.startsWith('cdc_adoQpoasnfa76pfcZLmcfl_'))) {
      hints.push('chromedriver-globals');
    }
  } catch {
    // Restricted browsing contexts can reject property inspection; send no hint.
  }
  return hints.slice(0, 8);
}

/**
 * Input for {@link buildTelemetry}: timestamps use the `monotonicNow()` clock
 * (ms); a `null` start time (no interaction yet) reports duration 0.
 */
export interface TelemetryInput {
  /** Monotonic start of the first interaction, or `null` if there was none. */
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  signals: ClientSignals;
  locale: string;
  /** Injectable clock for deterministic tests. */
  endTime?: number;
}

/**
 * Build the `track.v1` payload: rounded, non-negative `durationMs`; pointer
 * path evenly down-sampled to ≤256 points (endpoints kept); latest 32 clicks;
 * samples shallow-copied so later buffer changes cannot alter the payload.
 */
export function buildTelemetry(input: TelemetryInput): Telemetry {
  const endTime = input.endTime ?? monotonicNow();
  const durationMs =
    input.startTime === null ? 0 : Math.max(0, Math.round(endTime - input.startTime));

  return {
    schema: 'track.v1',
    durationMs,
    pointer: sampleTrack(input.pointer, MAX_TRACK_POINTS).map((point) => ({ ...point })),
    // `slice(-MAX_TRACK_CLICKS)` keeps the most recent clicks (server limit is 32).
    clicks: input.clicks.slice(-MAX_TRACK_CLICKS).map((click) => ({ ...click })),
    signals: input.signals,
    locale: input.locale,
  };
}
