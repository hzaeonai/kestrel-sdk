/**
 * Runtime guard rails for the Kestrel `1.0` protocol. Server payloads are
 * untrusted: parsers validate required fields, drop unknown params, apply
 * documented defaults and throw transport-level `KESTREL_BAD_RESPONSE` when
 * malformed. Answer helpers validate and detach data before `/v1/verify`.
 */
import { KestrelRequestError } from './errors';
import {
  API_VERSION,
  type AnswerKind,
  type CaptchaAnswer,
  type ChallengeCanvas,
  type ChallengeData,
  type ChallengeImages,
  type ChallengeParams,
  type ChallengePrompt,
  type ChallengeResponse,
  type ChallengeType,
  type InteractionKind,
  type NormalizedPoint,
  type VerifySuccessResponse,
} from './types';

/** Every challenge family supported by this SDK version, in declaration order. */
export const CHALLENGE_TYPES: readonly ChallengeType[] = [
  'SLIDER',
  'ICON_PICK',
  'SOLID_PICK',
  'ROTATE',
  'ICON_PAIR',
  'SHAPE_COUNT',
];
/** Every interaction kind supported by this SDK version, in declaration order. */
export const INTERACTION_KINDS: readonly InteractionKind[] = [
  'slide',
  'click',
  'sequence-click',
  'rotate',
  'pair-click',
  'number',
];
/** Every answer discriminant accepted by `/v1/verify`. */
export const ANSWER_KINDS: readonly AnswerKind[] = [
  'slide',
  'click',
  'sequence-click',
  'rotate',
  'number',
];

/** The interactions introduced for the second-generation challenge set. */
const INTERACTION_TYPE: Partial<Record<InteractionKind, ChallengeType>> = {
  rotate: 'ROTATE',
  'pair-click': 'ICON_PAIR',
  number: 'SHAPE_COUNT',
};

/** New families restricted to one interaction; legacy types may share click variants. */
const STRICT_CHALLENGE_TYPES: readonly ChallengeType[] = ['ROTATE', 'ICON_PAIR', 'SHAPE_COUNT'];

/** Minimum logical inner-disc diameter for ROTATE challenges (canvas units). */
export const MIN_ROTATE_DIAMETER = 80;
/** Maximum logical inner-disc diameter for ROTATE challenges (canvas units). */
export const MAX_ROTATE_DIAMETER = 280;
/** Keypad upper bound used when SHAPE_COUNT omits `params.maxValue`. */
export const DEFAULT_MAX_VALUE = 8;
/** Lowest accepted SHAPE_COUNT keypad bound. */
export const MIN_MAX_VALUE = 1;
/** Highest accepted SHAPE_COUNT keypad bound. */
export const MAX_MAX_VALUE = 10;

/** Rejections that need an explicit user action and must not auto-loop. */
export const BLOCKED_ERROR_CODES: ReadonlySet<string> = new Set([
  'KESTREL_RISK_BLOCKED',
  'KESTREL_RATE_LIMITED',
  'KESTREL_LICENSE_INVALID',
]);

/** Verification outcomes that are automatically replaced with a new challenge. */
export const AUTO_REFRESH_ERROR_CODES: ReadonlySet<string> = new Set([
  'KESTREL_MISMATCH',
  'KESTREL_EXPIRED',
]);

/** Transport failures emitted as `error`; `KESTREL_ABORTED` is ignored as a cancellation. */
export const TRANSPORT_ERROR_CODES: ReadonlySet<string> = new Set([
  'KESTREL_NETWORK_ERROR',
  'KESTREL_TIMEOUT',
  'KESTREL_BAD_RESPONSE',
  'KESTREL_ABORTED',
]);

/** Type guard for plain JSON objects (arrays and `null` are rejected). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Type guard for a supported `ChallengeType` string. */
export function isChallengeType(value: unknown): value is ChallengeType {
  return typeof value === 'string' && (CHALLENGE_TYPES as readonly string[]).includes(value);
}

/** Type guard for a supported `InteractionKind` string. */
export function isInteractionKind(value: unknown): value is InteractionKind {
  return typeof value === 'string' && (INTERACTION_KINDS as readonly string[]).includes(value);
}

/** Type guard for a supported answer `kind` discriminant. */
export function isAnswerKind(value: unknown): value is AnswerKind {
  return typeof value === 'string' && (ANSWER_KINDS as readonly string[]).includes(value);
}

/** Malformed payloads are always transport errors, so the UI emits `error`. */
function badResponse(detail: string): KestrelRequestError {
  return new KestrelRequestError('KESTREL_BAD_RESPONSE', detail, { transport: true });
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Positive finite number, or `fallback` when missing/invalid (used for `expiresIn`). */
function positiveNumber(value: unknown, fallback: number): number {
  const number = finiteNumber(value);
  return number !== undefined && number > 0 ? number : fallback;
}

/** `text` is required (rendered verbatim); `key` falls back to `prompt`. */
function parsePrompt(value: unknown): ChallengePrompt {
  if (!isRecord(value)) throw badResponse('Challenge prompt is missing.');
  const text = nonEmptyString(value.text);
  if (!text) throw badResponse('Challenge prompt text is missing.');
  const prompt: ChallengePrompt = {
    key: nonEmptyString(value.key) ?? 'prompt',
    text,
  };
  if (isRecord(value.params)) prompt.params = value.params;
  return prompt;
}

function parseCanvas(value: unknown): ChallengeCanvas {
  if (!isRecord(value)) throw badResponse('Challenge canvas is missing.');
  const width = finiteNumber(value.width);
  const height = finiteNumber(value.height);
  if (width === undefined || height === undefined || width <= 0 || height <= 0) {
    throw badResponse('Challenge canvas dimensions are invalid.');
  }
  return { width, height };
}

/** `background` is mandatory; `piece`/`inner` are kept only when non-blank. */
function parseImages(value: unknown): ChallengeImages {
  if (!isRecord(value)) throw badResponse('Challenge images are missing.');
  const background = nonEmptyString(value.background);
  if (!background) throw badResponse('Challenge background image is missing.');
  const images: ChallengeImages = { background };
  const piece = nonEmptyString(value.piece);
  if (piece) images.piece = piece;
  const inner = nonEmptyString(value.inner);
  if (inner) images.inner = inner;
  return images;
}

/**
 * Whitelist known params (unknown keys dropped), clamp `maxValue` to 1..10 and
 * floor integer counts. Type-dependent range checks happen in `parseChallengeResponse`.
 */
function parseParams(value: unknown): ChallengeParams | undefined {
  if (!isRecord(value)) return undefined;
  const params: ChallengeParams = {};
  for (const key of ['pieceTop', 'pieceWidth', 'pieceHeight', 'maxSlide'] as const) {
    const number = finiteNumber(value[key]);
    if (number !== undefined) params[key] = number;
  }
  const maxClicks = finiteNumber(value.maxClicks);
  if (maxClicks !== undefined) {
    params.maxClicks = Math.max(1, Math.floor(maxClicks));
  }
  const diameter = finiteNumber(value.diameter);
  if (diameter !== undefined) params.diameter = diameter;
  const maxValue = finiteNumber(value.maxValue);
  // Values below 1 are treated as absent and replaced by the default later.
  if (maxValue !== undefined && maxValue >= MIN_MAX_VALUE) {
    params.maxValue = Math.min(MAX_MAX_VALUE, Math.floor(maxValue));
  }
  return params;
}

/**
 * Validate a `POST /v1/challenge` response. ALLOW requires a ticket
 * (`expiresIn` defaults to 120s); CHALLENGE validates id, type/interaction
 * pair, prompt, canvas, images and interaction params (`expiresIn` defaults
 * to 60s). Returns only known fields; malformed input throws
 * `KESTREL_BAD_RESPONSE` (transport).
 */
export function parseChallengeResponse(payload: unknown): ChallengeResponse {
  if (!isRecord(payload)) throw badResponse('Challenge response is not an object.');

  if (payload.decision === 'ALLOW') {
    // Seamless approval: no canvas or interaction is returned, just a ticket.
    const ticket = nonEmptyString(payload.ticket);
    if (!ticket) throw badResponse('ALLOW response is missing a ticket.');
    return {
      apiVersion: API_VERSION,
      decision: 'ALLOW',
      ticket,
      expiresIn: positiveNumber(payload.expiresIn, 120),
    };
  }

  if (payload.decision !== 'CHALLENGE') {
    throw badResponse('Challenge decision is missing.');
  }

  const challengeId = nonEmptyString(payload.challengeId);
  if (!challengeId) throw badResponse('Challenge id is missing.');
  if (!isChallengeType(payload.type)) throw badResponse('Challenge type is not supported.');
  if (!isInteractionKind(payload.interaction)) {
    throw badResponse('Challenge interaction is not supported.');
  }
  const prompt = parsePrompt(payload.prompt);
  const canvas = parseCanvas(payload.canvas);
  const images = parseImages(payload.images);
  let params = parseParams(payload.params);
  const interaction = payload.interaction;
  const type = payload.type;

  // New challenge types have a one-to-one interaction contract. Legacy
  // ICON_PICK / SOLID_PICK challenges keep their click / sequence-click pair.
  const expectedType = INTERACTION_TYPE[interaction];
  if (expectedType) {
    if (type !== expectedType) {
      throw badResponse('Challenge type does not match its interaction.');
    }
  } else if (STRICT_CHALLENGE_TYPES.includes(type)) {
    throw badResponse('Challenge interaction does not match its type.');
  }

  if (interaction === 'slide') {
    if (!images.piece) throw badResponse('Slider piece image is missing.');
    const pieceTop = params?.pieceTop;
    const pieceWidth = params?.pieceWidth;
    const pieceHeight = params?.pieceHeight;
    const maxSlide = params?.maxSlide;
    // Geometry must fit the logical canvas: a piece wider than the canvas or
    // a non-positive travel range would make the slider unsolvable.
    if (
      pieceTop === undefined ||
      pieceWidth === undefined ||
      pieceHeight === undefined ||
      maxSlide === undefined ||
      pieceTop < 0 ||
      pieceWidth <= 0 ||
      pieceHeight <= 0 ||
      maxSlide <= 0 ||
      pieceWidth >= canvas.width ||
      pieceHeight > canvas.height
    ) {
      throw badResponse('Slider parameters are invalid.');
    }
  }

  if (interaction === 'rotate') {
    if (!images.background || !images.inner) {
      throw badResponse('Rotation challenge images are missing.');
    }
    const diameter = params?.diameter;
    // The disc diameter is in logical canvas units; 80..280 keeps the ring
    // visible and proportional on every supported canvas size.
    if (
      diameter === undefined ||
      !Number.isFinite(diameter) ||
      diameter < MIN_ROTATE_DIAMETER ||
      diameter > MAX_ROTATE_DIAMETER
    ) {
      throw badResponse('Rotation diameter is invalid.');
    }
  }

  if (interaction === 'pair-click' && !images.background) {
    throw badResponse('Pair challenge background image is missing.');
  }

  // The number-pad component only needs the background illustration.
  if (interaction === 'number' && !images.background) {
    throw badResponse('Number challenge background image is missing.');
  }

  // Normalise the two bounds the new interactions depend on so components can
  // trust them: a pair is always two picks and the keypad has a safe range.
  if (interaction === 'pair-click') {
    params = { ...(params ?? {}), maxClicks: 2 };
  }
  if (interaction === 'number') {
    params = { ...(params ?? {}), maxValue: params?.maxValue ?? DEFAULT_MAX_VALUE };
  }

  const challenge: ChallengeData = {
    apiVersion: API_VERSION,
    decision: 'CHALLENGE',
    challengeId,
    type,
    prompt,
    interaction,
    canvas,
    images,
    expiresIn: positiveNumber(payload.expiresIn, 60),
  };
  // Optional metadata is copied only when it is a non-empty string, so
  // consumers never see `undefined` or whitespace-only values.
  const protocolVersion = nonEmptyString(payload.protocolVersion);
  if (protocolVersion) challenge.protocolVersion = protocolVersion;
  const theme = nonEmptyString(payload.theme);
  if (theme) challenge.theme = theme;
  if (params) challenge.params = params;
  return challenge;
}

/** Accept only `result: 'PASS'` with a ticket (`expiresIn` defaults to 120s). */
export function parseVerifyResponse(payload: unknown): VerifySuccessResponse {
  if (!isRecord(payload) || payload.result !== 'PASS') {
    throw badResponse('Verification response is invalid.');
  }
  const ticket = nonEmptyString(payload.ticket);
  if (!ticket) throw badResponse('Verification response is missing a ticket.');
  return {
    apiVersion: API_VERSION,
    result: 'PASS',
    ticket,
    expiresIn: positiveNumber(payload.expiresIn, 120),
  };
}

/** `KESTREL_ABORTED` from a superseded request/unmount; must not change state or emit. */
export function isCancelledError(error: unknown): boolean {
  return error instanceof KestrelRequestError && error.code === 'KESTREL_ABORTED';
}

function validNormalizedCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10000;
}

function validNormalizedPoint(value: unknown): value is NormalizedPoint {
  return isRecord(value) && validNormalizedCoordinate(value.x) && validNormalizedCoordinate(value.y);
}

/**
 * Runtime guard for submitted answers (coordinates are 0..10000 integers):
 * `slide.x` 0..10000; `click` 1–2 points; `sequence-click` 1–8 points;
 * `rotate.angle` integer 0..359; `number.value` integer 1..10. The component
 * further restricts the number by the challenge's `params.maxValue`.
 */
export function isCaptchaAnswer(value: unknown): value is CaptchaAnswer {
  if (!isRecord(value) || !isAnswerKind(value.kind)) return false;
  switch (value.kind) {
    case 'slide':
      return validNormalizedCoordinate(value.x);
    case 'click':
      return (
        Array.isArray(value.points) &&
        (value.points.length === 1 || value.points.length === 2) &&
        value.points.every(validNormalizedPoint)
      );
    case 'sequence-click':
      return (
        Array.isArray(value.points) &&
        value.points.length >= 1 &&
        value.points.length <= 8 &&
        value.points.every(validNormalizedPoint)
      );
    case 'rotate':
      return (
        typeof value.angle === 'number' &&
        Number.isInteger(value.angle) &&
        value.angle >= 0 &&
        value.angle < 360
      );
    case 'number':
      return (
        typeof value.value === 'number' &&
        Number.isInteger(value.value) &&
        value.value >= 1 &&
        value.value <= 10
      );
    default:
      return false;
  }
}

/**
 * Validate and return a detached JSON-ready object (no shared arrays/points).
 * Invalid input throws `KESTREL_BAD_REQUEST` (`transport: false`) for a caller bug.
 */
export function serializeAnswer(answer: CaptchaAnswer): CaptchaAnswer {
  if (!isCaptchaAnswer(answer)) {
    throw new KestrelRequestError('KESTREL_BAD_REQUEST', 'Challenge answer is invalid.');
  }
  switch (answer.kind) {
    case 'slide':
      return { kind: 'slide', x: answer.x };
    case 'click':
      return {
        kind: 'click',
        points: answer.points.map((point) => ({ x: point.x, y: point.y })),
      };
    case 'sequence-click':
      return {
        kind: 'sequence-click',
        points: answer.points.map((point) => ({ x: point.x, y: point.y })),
      };
    case 'rotate':
      return { kind: 'rotate', angle: answer.angle };
    case 'number':
      return { kind: 'number', value: answer.value };
    default:
      throw new KestrelRequestError('KESTREL_BAD_REQUEST', 'Challenge answer is invalid.');
  }
}
