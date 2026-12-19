export const SDK_VERSION = '1.0.0' as const;
export const API_VERSION = '1.0' as const;

export type ChallengeType =
  | 'SLIDER'
  | 'ICON_PICK'
  | 'SOLID_PICK'
  | 'ROTATE'
  | 'ICON_PAIR'
  | 'SHAPE_COUNT';
export type InteractionKind =
  | 'slide'
  | 'click'
  | 'sequence-click'
  | 'rotate'
  | 'pair-click'
  | 'number';
export type CaptchaStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'verifying'
  | 'success'
  | 'error'
  | 'blocked';
export type CaptchaMode = 'inline' | 'modal';
export type CaptchaAppearance = 'light' | 'dark';
export type TelemetryLevel = 'full' | 'minimal';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface RelativePoint {
  x: number;
  y: number;
}

export interface TrackPoint extends RelativePoint {
  /** Milliseconds since the first interaction. */
  t: number;
}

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

export interface ClickAnswer {
  kind: 'click';
  points: NormalizedPoint[];
}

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
  | SlideAnswer
  | ClickAnswer
  | SequenceClickAnswer
  | RotateAnswer
  | NumberAnswer;

export type AnswerKind = CaptchaAnswer['kind'];

export interface ClientSignals {
  webdriver: boolean;
  languages?: string[];
  language: string;
  platform?: string;
  timezone: string;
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
}

export interface ClientDescriptor {
  sdkVersion: string;
  timezone: string;
  language: string;
  signals: ClientSignals;
}

export interface ChallengePrompt {
  key: string;
  params?: Record<string, unknown>;
  text: string;
}

export interface ChallengeCanvas {
  width: number;
  height: number;
}

export interface ChallengeImages {
  background: string;
  piece?: string;
  /** Square PNG for ROTATE challenges; transparent outside the inner disc. */
  inner?: string;
}

export interface SliderChallengeParams {
  pieceTop: number;
  pieceWidth: number;
  pieceHeight: number;
  maxSlide: number;
}

export interface ChallengeParams extends Partial<SliderChallengeParams> {
  maxClicks?: number;
  /** Logical inner-disc diameter on the challenge canvas, 80..280. */
  diameter?: number;
  /** SHAPE_COUNT keypad upper bound, integer 1..10 (default 8). */
  maxValue?: number;
}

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
  expiresIn: number;
}

export interface AllowData {
  apiVersion: '1.0';
  decision: 'ALLOW';
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

export type ChallengeResponse = ChallengeData | AllowData;

export interface VerifySuccessResponse {
  apiVersion: '1.0';
  result: 'PASS';
  ticket: string;
  expiresIn: number;
}

export interface ChallengeRequest {
  apiVersion: '1.0';
  scene: string;
  siteKey?: string;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  locale: string;
  theme?: string;
  client: ClientDescriptor;
}

export interface Telemetry {
  schema: 'track.v1';
  durationMs: number;
  pointer: TrackPoint[];
  clicks: TrackClick[];
  signals: ClientSignals;
  locale: string;
}

export interface VerifyRequest {
  apiVersion: '1.0';
  challengeId: string;
  answer: CaptchaAnswer;
  telemetry: Telemetry;
}

export interface ApiErrorPayload {
  apiVersion?: string;
  code?: string;
  message?: string;
  requestId?: string;
}

export interface VerifiedEvent {
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

export interface FailedEvent {
  code: string;
  message: string;
}

export interface CaptchaErrorEvent {
  code: string;
  message: string;
}

export interface LoadedEvent {
  challengeId: string;
  type: ChallengeType;
  interaction: InteractionKind;
  prompt: ChallengePrompt;
}

export interface CaptchaErrorState {
  code: string;
  message: string;
}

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
  mode?: CaptchaMode;
  /** Visual theme; both light and dark use the modern gray-white-blue system. */
  appearance?: CaptchaAppearance;
  /** Lab/test preference. Omit in production login flows. */
  preferredType?: ChallengeType;
  /** Lab/test recipe preference. Omit in production login flows. */
  preferredRecipe?: string;
  telemetryLevel?: TelemetryLevel;
  autoLoad?: boolean;
  headers?: Record<string, string>;
}

export interface KestrelCaptchaExpose {
  refresh: () => Promise<void>;
  reset: () => Promise<void>;
  open: () => void;
  close: () => void;
  getState: () => KestrelCaptchaState;
  getTicket: () => string | null;
}

export interface PointerSample extends RelativePoint {}

export interface ClickSample extends RelativePoint {
  n: number;
}
