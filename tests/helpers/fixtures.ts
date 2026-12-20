import { parseChallengeResponse } from '../../src/protocol';
import type { ChallengeData, ChallengeType, InteractionKind } from '../../src/types';

/** Smallest valid 1x1 transparent PNG, encoded as a canonical padded Base64 data URL. */
export const PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const INTERACTION_TYPES: Record<InteractionKind, ChallengeType> = {
  slide: 'SLIDER',
  click: 'ICON_PICK',
  'sequence-click': 'ICON_PICK',
  rotate: 'ROTATE',
  'pair-click': 'ICON_PAIR',
  number: 'SHAPE_COUNT',
};

/**
 * Raw `/v1/challenge` CHALLENGE payload satisfying the strict protocol parser
 * (absolute raster data URLs, matching type/interaction pairs, valid params).
 */
export function challengePayload(
  interaction: InteractionKind,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    apiVersion: '1.0',
    decision: 'CHALLENGE',
    challengeId: `ch_${interaction}`,
    type: INTERACTION_TYPES[interaction],
    interaction,
    prompt: { key: `prompt.${interaction}`, text: `Solve the ${interaction} challenge` },
    canvas: { width: 400, height: 300 },
    images: { background: PIXEL_PNG },
    expiresIn: 60,
  };
  switch (interaction) {
    case 'slide':
      base.images = { background: PIXEL_PNG, piece: PIXEL_PNG };
      base.params = { pieceTop: 20, pieceWidth: 80, pieceHeight: 60, maxSlide: 240 };
      break;
    case 'rotate':
      base.images = { background: PIXEL_PNG, inner: PIXEL_PNG };
      base.params = { diameter: 160 };
      break;
    case 'sequence-click':
      base.params = { maxClicks: 3 };
      break;
    case 'pair-click':
      base.params = { maxClicks: 2 };
      break;
    case 'number':
      base.params = { maxValue: 6 };
      break;
    default:
      break;
  }
  return { ...base, ...overrides };
}

/** Validated challenge object as the component receives it after parsing. */
export function makeChallenge(
  interaction: InteractionKind,
  overrides: Record<string, unknown> = {},
): ChallengeData {
  const parsed = parseChallengeResponse(challengePayload(interaction, overrides));
  if (parsed.decision !== 'CHALLENGE') throw new Error('Fixture must be a CHALLENGE response');
  return parsed;
}

export function allowPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    apiVersion: '1.0',
    decision: 'ALLOW',
    ticket: 'tk_allow',
    expiresIn: 120,
    ...overrides,
  };
}

export function passPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    apiVersion: '1.0',
    result: 'PASS',
    ticket: 'tk_pass',
    expiresIn: 120,
    ...overrides,
  };
}

export function apiErrorPayload(
  code: string,
  message = 'The server rejected the request.',
): Record<string, unknown> {
  return { apiVersion: '1.0', code, message };
}

/** Typed view of a recorded `/v1/challenge` request body. */
export interface ChallengeRequestBody {
  apiVersion: string;
  scene: string;
  locale: string;
  siteKey?: string;
  theme?: string;
  preferredType?: string;
  preferredRecipe?: string;
  client: {
    sdkVersion: string;
    timezone: string;
    language: string;
    signals: Record<string, unknown>;
  };
}

/** Typed view of a recorded `/v1/verify` request body. */
export interface VerifyRequestBody {
  apiVersion: string;
  challengeId: string;
  answer: Record<string, unknown>;
  telemetry: {
    schema: string;
    privacyMode?: string;
    durationMs: number;
    pointer: Array<Record<string, number>>;
    clicks: Array<Record<string, number>>;
    signals: Record<string, unknown>;
    locale: string;
  };
}
