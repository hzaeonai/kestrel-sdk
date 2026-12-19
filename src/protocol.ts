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

export const CHALLENGE_TYPES: readonly ChallengeType[] = [
  'SLIDER',
  'ICON_PICK',
  'SOLID_PICK',
  'ROTATE',
  'ICON_PAIR',
  'SHAPE_COUNT',
];
export const INTERACTION_KINDS: readonly InteractionKind[] = [
  'slide',
  'click',
  'sequence-click',
  'rotate',
  'pair-click',
  'number',
];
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

const STRICT_CHALLENGE_TYPES: readonly ChallengeType[] = ['ROTATE', 'ICON_PAIR', 'SHAPE_COUNT'];

export const MIN_ROTATE_DIAMETER = 80;
export const MAX_ROTATE_DIAMETER = 280;
export const DEFAULT_MAX_VALUE = 8;
export const MIN_MAX_VALUE = 1;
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

export const TRANSPORT_ERROR_CODES: ReadonlySet<string> = new Set([
  'KESTREL_NETWORK_ERROR',
  'KESTREL_TIMEOUT',
  'KESTREL_BAD_RESPONSE',
  'KESTREL_ABORTED',
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isChallengeType(value: unknown): value is ChallengeType {
  return typeof value === 'string' && (CHALLENGE_TYPES as readonly string[]).includes(value);
}

export function isInteractionKind(value: unknown): value is InteractionKind {
  return typeof value === 'string' && (INTERACTION_KINDS as readonly string[]).includes(value);
}

export function isAnswerKind(value: unknown): value is AnswerKind {
  return typeof value === 'string' && (ANSWER_KINDS as readonly string[]).includes(value);
}

function badResponse(detail: string): KestrelRequestError {
  return new KestrelRequestError('KESTREL_BAD_RESPONSE', detail, { transport: true });
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function positiveNumber(value: unknown, fallback: number): number {
  const number = finiteNumber(value);
  return number !== undefined && number > 0 ? number : fallback;
}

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
  if (maxValue !== undefined && maxValue >= MIN_MAX_VALUE) {
    params.maxValue = Math.min(MAX_MAX_VALUE, Math.floor(maxValue));
  }
  return params;
}

/**
 * Validate a `POST /v1/challenge` response and return a clean, typed object.
 * Malformed payloads become a transport-level KESTREL_BAD_RESPONSE error.
 */
export function parseChallengeResponse(payload: unknown): ChallengeResponse {
  if (!isRecord(payload)) throw badResponse('Challenge response is not an object.');

  if (payload.decision === 'ALLOW') {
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
  const protocolVersion = nonEmptyString(payload.protocolVersion);
  if (protocolVersion) challenge.protocolVersion = protocolVersion;
  const theme = nonEmptyString(payload.theme);
  if (theme) challenge.theme = theme;
  if (params) challenge.params = params;
  return challenge;
}

/** Validate a `POST /v1/verify` success response. */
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

/** Return true for errors that should be ignored because they were cancelled. */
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
 * Runtime guard for the answer shapes this SDK submits. Coordinates are the
 * 0..10000 normalised integers used by click / sequence-click answers; pair
 * answers reuse the click shape with exactly two points.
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
 * Validate and return a detached plain object suitable for JSON serialisation.
 * Throws KESTREL_BAD_REQUEST for an invalid answer, which indicates a caller
 * bug rather than a server problem.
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
