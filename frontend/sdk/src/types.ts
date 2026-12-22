/**
 * Public and wire-level types mirroring the Kestrel `1.0` protocol. Units:
 * normalized points are integers 0..10000, relative points are floats 0..1,
 * rotation angles are clockwise whole degrees 0..359, TTLs are seconds and
 * telemetry durations are milliseconds. Nullable state fields mean "not available".
 */

/** SDK version reported to the server as `client.sdkVersion`. */
export const SDK_VERSION = '2.0.1' as const;
/** Protocol version sent in request bodies and expected in responses. */
export const API_VERSION = '1.0' as const;

/**
 * Challenge families the server can issue. `ICON_PICK` and `SOLID_PICK` use
 * the click / sequence-click components; `ROTATE`, `ICON_PAIR` and
 * `SHAPE_COUNT` map one-to-one to rotate, pair-click and number.
 */
export type ChallengeType =
  'SLIDER' | 'ICON_PICK' | 'SOLID_PICK' | 'ROTATE' | 'ICON_PAIR' | 'SHAPE_COUNT';
/** Interaction component rendered for a challenge. */
export type InteractionKind =
  'slide' | 'click' | 'sequence-click' | 'rotate' | 'pair-click' | 'number';
/**
 * Component lifecycle. `idle → loading → ready → verifying → success`, with
 * `error` / `blocked` reached from load or verify. `success` is terminal
 * until the host calls `refresh()` / `reset()` or remounts.
 */
export type CaptchaStatus =
  'idle' | 'loading' | 'ready' | 'verifying' | 'success' | 'error' | 'blocked';
/** `inline` embeds the card in normal flow; `modal` shows it on demand via `open()`. */
export type CaptchaMode = 'inline' | 'modal';
/** Token set selected through `data-appearance`; both follow Kestrel UI 2.0. */
export type CaptchaAppearance = 'light' | 'dark';
/**
 * Telemetry profile for challenge/verify requests.
 *
 * - `full`: keeps optional environment signals and may add `automationHints`,
 *   plus behavioural pointer/click samples.
 * - `minimal`: sends only `webdriver`, `language` and `timezone` environment
 *   signals (no `automationHints`), plus behavioural samples.
 * - `off`: collects nothing and reads no environment APIs. Verification keeps
 *   the `track.v1` envelope with top-level `privacyMode: 'off'`, empty
 *   `pointer`/`clicks` arrays, `durationMs: 0`, and `signals: {}`; the
 *   challenge request sends `client.signals: {}` and no `automationHints`
 *   (challenge requests never carry `privacyMode`). The server uses the
 *   explicit `privacyMode: 'off'` marker to distinguish a privacy opt-out
 *   from missing telemetry and must not block solely for absent
 *   pointer/clicks/duration; answer validation and other risk checks still
 *   apply. `privacyMode` is client-supplied and forgeable: it only reduces
 *   the behavioural evidence available for scoring, it is not authentication
 *   or a guarantee against other risk signals (and `off` cannot report
 *   `webdriver`/automation hints). `full` and `minimal` never include it.
 */
export type TelemetryLevel = 'full' | 'minimal' | 'off';

/** Canvas-relative integer coordinates in `0..10000` (x right, y down). */
export interface NormalizedPoint {
  x: number;
  y: number;
}

/** Canvas-relative floats in `0..1`; used for live pointer and click telemetry. */
export interface RelativePoint {
  x: number;
  y: number;
}

/** One pointer sample: relative position plus milliseconds since the first interaction. */
export interface TrackPoint extends RelativePoint {
  /** Milliseconds since the first interaction. */
  t: number;
}

/** One click sample (canvas-relative) with elapsed time and one-based attempt index. */
export interface TrackClick extends RelativePoint {
  /** Milliseconds since the first interaction. */
  t: number;
  /** One-based click index across the challenge attempt. */
  n: number;
}

export interface SlideAnswer {
  kind: 'slide';
  /** 0..10000, normalised across the logical canvas width. */
  x: number;
}

/** Single-pick answer (`click` / `ICON_PICK` / `SOLID_PICK`): exactly one point. */
export interface ClickAnswer {
  kind: 'click';
  points: NormalizedPoint[];
}

/** Ordered multi-pick answer; points are listed in click order (1..8 points). */
export interface SequenceClickAnswer {
  kind: 'sequence-click';
  points: NormalizedPoint[];
}

/**
 * Clockwise rotation of the inner disc in whole degrees, 0..359.
 * `0` is the orientation delivered by the server.
 */
export interface RotateAnswer {
  kind: 'rotate';
  angle: number;
}

/** A selected number from the on-screen keypad, 1..params.maxValue (default 8). */
export interface NumberAnswer {
  kind: 'number';
  value: number;
}

/**
 * `click` carries one point for a single pick and two points for a
 * `pair-click` challenge. `sequence-click` carries the ordered picks.
 */
export type CaptchaAnswer =
  SlideAnswer | ClickAnswer | SequenceClickAnswer | RotateAnswer | NumberAnswer;

/** Discriminant values of {@link CaptchaAnswer}. */
export type AnswerKind = CaptchaAnswer['kind'];

/**
 * Non-invasive environment snapshot for risk scoring. Optional fields are only
 * added when the browser exposes a finite value; no page content, form input,
 * storage or third-party state is read. Every field is optional because
 * `collectSignals('off')` returns an empty object `{}` without touching any
 * environment API; `full`/`minimal` populate their declared fields.
 */
export interface ClientSignals {
  /** Navigator webdriver flag; `true` in many automation contexts; absent in `off` mode. */
  webdriver?: boolean;
  languages?: string[];
  /** Primary browser language tag; absent in `off` mode. */
  language?: string;
  platform?: string;
  /** IANA timezone name, `UTC` when Intl resolution fails; absent in `off` mode. */
  timezone?: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  touchPoints?: number;
  screen?: {
    w: number;
    h: number;
  };
  viewport?: {
    w: number;
    h: number;
  };
  devicePixelRatio?: number;
  cookieEnabled?: boolean;
  /**
   * Optional, bounded names of browser-level automation helpers observed in
   * `full` telemetry (for example a Playwright binding or ChromeDriver global).
   * This is a supplemental risk hint, not proof that the visitor is a bot;
   * legitimate browser extensions can expose similarly named globals.
   */
  automationHints?: string[];
}

/** Client block attached to every challenge request. */
export interface ClientDescriptor {
  sdkVersion: string;
  timezone: string;
  /** Normalized UI locale, identical to `ChallengeRequest.locale`. */
  language: string;
  signals: ClientSignals;
}

/** Server-provided prompt; `text` is already localized for the request locale. */
export interface ChallengePrompt {
  /** Stable prompt identifier, e.g. `rotate.align`. */
  key: string;
  /** Public, non-secret task metadata (shape names, extremes, etc.). */
  params?: Record<string, unknown>;
  /** Localized instruction shown above the canvas. */
  text: string;
}

/** Logical canvas size in CSS pixels; the rendered width is responsive while the aspect ratio is kept. */
export interface ChallengeCanvas {
  width: number;
  height: number;
}

/**
 * Data-URL assets for the challenge; at least `background` is always present.
 * The protocol parser only accepts embedded raster PNG/JPEG/WebP base64 data
 * URLs (see `parseImageDataUrl`), so every `<img :src>` is a validated
 * `data:image/...;base64,...` string and never a remote/scriptable URL.
 */
export interface ChallengeImages {
  /** Full background image (for ROTATE it contains the target ring/knob); validated raster data URL. */
  background: string;
  /** Transparent puzzle piece for SLIDER challenges; validated raster data URL. */
  piece?: string;
  /** Square PNG for ROTATE challenges; transparent outside the inner disc; validated raster data URL. */
  inner?: string;
}

/** SLIDER geometry in logical canvas units. */
export interface SliderChallengeParams {
  pieceTop: number;
  pieceWidth: number;
  pieceHeight: number;
  maxSlide: number;
}

/** Optional per-challenge parameters; unknown fields are dropped by the parser. */
export interface ChallengeParams extends Partial<SliderChallengeParams> {
  /** Number of picks for click/sequence challenges; a pair is normalized to 2. */
  maxClicks?: number;
  /** Logical inner-disc diameter on the challenge canvas, 80..280. */
  diameter?: number;
  /** SHAPE_COUNT keypad upper bound, integer 1..10 (default 8). */
  maxValue?: number;
}

/** Validated `CHALLENGE` response: a solvable task plus its localized prompt and TTL. */
export interface ChallengeData {
  apiVersion: '1.0';
  decision: 'CHALLENGE';
  protocolVersion?: string;
  challengeId: string;
  type: ChallengeType;
  theme?: string;
  prompt: ChallengePrompt;
  interaction: InteractionKind;
  canvas: ChallengeCanvas;
  images: ChallengeImages;
  params?: ChallengeParams;
  /** Remaining lifetime in seconds; missing values default to 60. */
  expiresIn: number;
}

/** Validated `ALLOW` response: no challenge is shown, a ticket is issued immediately. */
export interface AllowData {
  apiVersion: '1.0';
  decision: 'ALLOW';
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

/** Successful `/v1/challenge` payload: either a task or a seamless approval. */
export type ChallengeResponse = ChallengeData | AllowData;

/** Validated `/v1/verify` success payload. */
export interface VerifySuccessResponse {
  apiVersion: '1.0';
  result: 'PASS';
  ticket: string;
  expiresIn: number;
}

/** Request body for `POST /v1/challenge`. */
export interface ChallengeRequest {
  apiVersion: '1.0';
  scene: string;
  siteKey?: string;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  /** Normalized locale (`zh-CN` or `en-US`); the server localizes prompts with it. */
  locale: string;
  theme?: string;
  client: ClientDescriptor;
}

/**
 * Behavioural telemetry attached to `/v1/verify` (`track.v1` schema). In
 * `telemetryLevel: 'off'` this keeps the same shape with `durationMs: 0`,
 * `pointer: []`, `clicks: []` and `signals: {}`.
 */
export interface Telemetry {
  schema: 'track.v1';
  /**
   * Present only when `telemetryLevel === 'off'`. The server uses this
   * explicit client-supplied marker to treat the empty behavioural fields and
   * zero duration as a privacy opt-out instead of missing telemetry, so those
   * absences do not alone block verification; answer validation and other
   * risk checks still run. The marker is forgeable and only reduces
   * behavioural evidence — it is not authentication. `full`/`minimal` never
   * include this property.
   */
  readonly privacyMode?: 'off';
  /**
   * Milliseconds from first interaction to submission; 0 when there was no
   * interaction (or in `telemetryLevel: 'off'`), at least 1 ms once an
   * interaction started with a non-negative clock reading.
   */
  durationMs: number;
  pointer: TrackPoint[];
  clicks: TrackClick[];
  signals: ClientSignals;
  locale: string;
}

/** Request body for `POST /v1/verify`. */
export interface VerifyRequest {
  apiVersion: '1.0';
  challengeId: string;
  answer: CaptchaAnswer;
  telemetry: Telemetry;
}

/** Optional error body shape returned by Kestrel endpoints on non-2xx responses. */
export interface ApiErrorPayload {
  apiVersion?: string;
  code?: string;
  message?: string;
  requestId?: string;
}

/** Payload of the `verified` event; `challengeId` / `type` are absent for seamless `ALLOW`. */
export interface VerifiedEvent {
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

/** Payload of the `failed` event for structured server rejections and local TTL expiry. */
export interface FailedEvent {
  code: string;
  message: string;
}

/** Payload of the `error` event for transport-level failures. */
export interface CaptchaErrorEvent {
  code: string;
  message: string;
}

/** Payload of the `loaded` event once a new challenge is ready. */
export interface LoadedEvent {
  challengeId: string;
  type: ChallengeType;
  interaction: InteractionKind;
  prompt: ChallengePrompt;
}

/** Last error captured for the current state; `message` is already localized. */
export interface CaptchaErrorState {
  code: string;
  message: string;
}

/** Immutable snapshot returned by `getState()`; nullable fields reflect the current phase. */
export interface KestrelCaptchaState {
  status: CaptchaStatus;
  challengeId: string | null;
  type: ChallengeType | null;
  interaction: InteractionKind | null;
  prompt: ChallengePrompt | null;
  ticket: string | null;
  expiresIn: number | null;
  secondsRemaining: number | null;
  error: CaptchaErrorState | null;
  answer: CaptchaAnswer | null;
}

export interface KestrelCaptchaProps {
  /** Base path of the Kestrel API, e.g. `/kestrel`. Trailing slashes are normalised. */
  apiBase?: string;
  scene?: string;
  siteKey?: string;
  /** Only sent when explicitly provided. */
  theme?: string;
  /**
   * UI copy and challenge-prompt language. `en` / `en-*` select English
   * (`en-US`); Chinese and any unknown tag fall back to `zh-CN`. The
   * normalised value is sent as the challenge request `locale`.
   */
  locale?: string;
  /** Overrides the localized default card title when non-empty. */
  title?: string;
  /** Shows the card branding. Set to false to hide both built-in and custom branding. */
  showBranding?: boolean;
  /** `inline` (default) or `modal`; switching to inline force-closes an open modal. */
  mode?: CaptchaMode;
  /** Visual theme; both light and dark use the modern gray-white-blue system. */
  appearance?: CaptchaAppearance;
  /** Lab/test preference. Omit in production login flows. */
  preferredType?: ChallengeType;
  /** Lab/test recipe preference. Omit in production login flows. */
  preferredRecipe?: string;
  /**
   * Telemetry signal profile; defaults to `full` (see {@link TelemetryLevel}).
   * `off` collects no behavioural samples and reads no environment signals.
   */
  telemetryLevel?: TelemetryLevel;
  /**
   * Timeout in milliseconds for each challenge and verify request. Valid
   * range 1000..120000; defaults to 30000. Out-of-range, non-finite or
   * non-numeric values fall back to 30000. Direct `postJson` callers still
   * default to 15000 when no `timeoutMs` is supplied.
   */
  requestTimeoutMs?: number;
  autoLoad?: boolean;
  /** Extra headers for both endpoints; merged over the protocol defaults. */
  headers?: Record<string, string>;
}

/** Imperative API exposed through `defineExpose` / template refs. */
export interface KestrelCaptchaExpose {
  /** Clear ticket, error and answer, abort in-flight work and load a new challenge. */
  refresh: () => Promise<void>;
  /** Same as `refresh()`; call after a failed host login to obtain a fresh challenge. */
  reset: () => Promise<void>;
  /** Modal mode only: show the dialog, focus the card and load when idle/error/blocked. */
  open: () => void;
  /** Modal mode only: close and restore focus; ignored while verifying. */
  close: () => void;
  /** Return a snapshot of the current state without exposing internal refs. */
  getState: () => KestrelCaptchaState;
  /** Return the issued ticket, or `null` until verification/ALLOW succeeds. */
  getTicket: () => string | null;
}

/** Relative canvas point emitted by pointer tracking (0..1, already clamped). */
export interface PointerSample extends RelativePoint {}

/** Click sample emitted before submission; `n` is the one-based click index for the attempt. */
export interface ClickSample extends RelativePoint {
  n: number;
}
