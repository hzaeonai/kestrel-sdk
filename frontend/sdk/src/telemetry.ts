/**
 * Behavioural telemetry for `POST /v1/verify` (`track.v1`): monotonic duration,
 * down-sampled pointer path, recent clicks and non-invasive environment signals.
 * Nothing here reads form values, page text, storage or third-party state.
 *
 * `telemetryLevel` controls collection:
 * - `full` (default) collects the environment snapshot (including fixed-name
 *   `automationHints`) and behavioural samples;
 * - `minimal` keeps only `webdriver`, `language` and `timezone` signals plus
 *   behavioural samples;
 * - `off` performs no collection at all: `collectSignals('off')` returns `{}`
 *   without touching `navigator`/`screen`/`window`/`Intl`, and verify telemetry
 *   keeps the `track.v1` envelope with top-level `privacyMode: 'off'`,
 *   `durationMs: 0`, `pointer: []`, `clicks: []` and `signals: {}`.
 *
 * `privacyMode: 'off'` is sent only on `off` verify telemetry (never on
 * `full`/`minimal` and never on challenge requests). The server uses this
 * client-supplied marker to distinguish an explicit privacy opt-out from
 * missing telemetry, so absent pointer/clicks/duration alone do not block;
 * answer validation and other risk checks still apply. The marker is
 * forgeable and only reduces behavioural evidence — it is not authentication.
 * An `off` client also cannot report `webdriver` or automation hints.
 */
import type { ClientSignals, Telemetry, TelemetryLevel, TrackClick, TrackPoint } from './types';
import { sampleTrack } from './utils';

/** Maximum pointer samples kept in a verify payload (server-side cap). */
export const MAX_TRACK_POINTS = 256;
/**
 * The server rejects telemetry.clicks lists longer than 32 entries. The
 * builder keeps the latest entries so recent interaction attempts survive.
 */
export const MAX_TRACK_CLICKS = 32;

/** Every accepted {@link TelemetryLevel} value, in declaration order. */
export const TELEMETRY_LEVELS: readonly TelemetryLevel[] = ['full', 'minimal', 'off'];

/** Runtime guard for a supported {@link TelemetryLevel}. */
export function isTelemetryLevel(value: unknown): value is TelemetryLevel {
  return typeof value === 'string' && (TELEMETRY_LEVELS as readonly string[]).includes(value);
}

/**
 * Resolve an untrusted/optional telemetry level: exact `'off'` and `'minimal'`
 * are preserved, everything else (missing/invalid) falls back to `'full'`.
 * A supplied `'off'` never degrades to `full` or `minimal`.
 */
export function normalizeTelemetryLevel(value: unknown): TelemetryLevel {
  return isTelemetryLevel(value) ? value : 'full';
}

/**
 * Fixed neutral timezone placeholder used in the challenge request envelope
 * when telemetry is `off`; reading the real timezone would collect an
 * environment signal.
 */
export const OFF_TELEMETRY_TIMEZONE = 'UTC';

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
 * privacy-reduced telemetry profile. `off` returns an empty object `{}` and
 * returns before touching `navigator`, `screen`, `window` or `Intl`, so no
 * environment value (including automation hints) is read or sent. Concurrently
 * `off` cannot report `webdriver`/automation hints to risk scoring.
 */
export function collectSignals(level: TelemetryLevel = 'full'): ClientSignals {
  const resolvedLevel = normalizeTelemetryLevel(level);
  // Privacy-first short-circuit: no navigator/screen/window/Intl access at all.
  if (resolvedLevel === 'off') return {};

  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithMemory) : undefined;
  const win = typeof window !== 'undefined' ? window : undefined;
  const scr = typeof screen !== 'undefined' ? screen : undefined;
  const language = typeof nav?.language === 'string' && nav.language ? nav.language : 'en-US';
  const timezone = safeTimezone();
  const webdriver = Boolean(nav?.webdriver);

  if (resolvedLevel === 'minimal') {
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
  /**
   * Telemetry profile; defaults to `full`. When `off`, the returned payload is
   * forced to `privacyMode: 'off'`, `durationMs: 0`, `pointer: []`,
   * `clicks: []`, `signals: {}` and the monotonic clock is not even read.
   * `full`/`minimal` never include `privacyMode`.
   */
  level?: TelemetryLevel;
}

/**
 * Build the `track.v1` payload: rounded, non-negative `durationMs` (0 only when
 * no interaction started or clocks are out of order, otherwise at least 1 ms
 * so an immediate keyboard submission still carries a positive duration);
 * pointer path evenly down-sampled to ≤256 points (endpoints kept); latest 32
 * clicks; samples shallow-copied so later buffer changes cannot alter the
 * payload. With `level: 'off'` all behavioural data and signals are emptied,
 * top-level `privacyMode: 'off'` is added, and the clock is not read;
 * `full`/`minimal` payloads never contain `privacyMode`.
 */
export function buildTelemetry(input: TelemetryInput): Telemetry {
  if (normalizeTelemetryLevel(input.level) === 'off') {
    return {
      schema: 'track.v1',
      privacyMode: 'off',
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: {},
      locale: input.locale,
    };
  }

  const endTime = input.endTime ?? monotonicNow();
  const elapsed = input.startTime === null ? 0 : Math.max(0, Math.round(endTime - input.startTime));
  const started = input.startTime !== null && endTime >= input.startTime;
  const durationMs = started ? Math.max(1, elapsed) : elapsed;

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

/** Input for {@link buildVerifyTelemetry}: samples plus the active profile. */
export interface VerifyTelemetryInput {
  /** Telemetry profile; `off` forces empty samples, duration 0 and `signals: {}`. */
  level: TelemetryLevel;
  /** Monotonic start of the first real interaction, or `null` if none happened. */
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  locale: string;
  /** Injectable clock for deterministic tests. */
  endTime?: number;
}

/**
 * Assemble verify telemetry for a telemetry profile. `full`/`minimal` collect
 * signals at submit time and keep samples; `off` never calls `collectSignals`
 * (so no environment API is touched) and returns the protocol-valid empty
 * `track.v1` payload with top-level `privacyMode: 'off'`, `durationMs: 0`,
 * `pointer: []`, `clicks: []`, `signals: {}`, even if sample buffers were
 * passed in. `full`/`minimal` payloads never include `privacyMode`. The marker
 * tells the server this is an explicit privacy opt-out rather than missing
 * telemetry; it is client-supplied/forgeable and only reduces behavioural
 * evidence, not authentication.
 */
export function buildVerifyTelemetry(input: VerifyTelemetryInput): Telemetry {
  const level = normalizeTelemetryLevel(input.level);
  if (level === 'off') {
    return {
      schema: 'track.v1',
      privacyMode: 'off',
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: {},
      locale: input.locale,
    };
  }
  return buildTelemetry({
    level,
    startTime: input.startTime,
    pointer: input.pointer,
    clicks: input.clicks,
    signals: collectSignals(level),
    locale: input.locale,
    endTime: input.endTime,
  });
}
