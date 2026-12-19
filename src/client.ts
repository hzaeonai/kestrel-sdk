import { KestrelRequestError } from './errors';
import { normalizeLocale } from './i18n';
import { collectSignals } from './telemetry';
import {
  API_VERSION,
  SDK_VERSION,
  type ChallengeRequest,
  type ChallengeType,
  type TelemetryLevel,
  type VerifyRequest,
} from './types';

export const REQUEST_TIMEOUT_MS = 15000;

/** Strip trailing slashes; an empty base or `/` resolves to origin-relative URLs. */
export function normalizeApiBase(apiBase?: string | null): string {
  const trimmed = (apiBase ?? '').trim();
  if (!trimmed || trimmed === '/') return '';
  return trimmed.replace(/\/+$/, '');
}

/** Join a normalised API base and a protocol path such as `/v1/challenge`. */
export function buildApiUrl(apiBase: string | null | undefined, path: string): string {
  const base = normalizeApiBase(apiBase);
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

export interface ChallengeRequestOptions {
  /** Business scene, e.g. `login`. */
  scene: string;
  /** UI locale; normalised to the supported `zh-CN` / `en-US` values. */
  locale?: string;
  /** Only included when non-empty. */
  siteKey?: string;
  /** Visual theme id; only included when provided. */
  theme?: string;
  /** Lab / test preference; omit in production flows. */
  preferredType?: ChallengeType;
  /** Lab / test recipe preference; omit in production flows. */
  preferredRecipe?: string;
  /** `minimal` keeps only webdriver, language and timezone in signals. */
  telemetryLevel?: TelemetryLevel;
}

/**
 * Build the `POST /v1/challenge` body from component props.
 *
 * The normalized locale is sent as both `request.locale` and
 * `request.client.language`, so server prompts and card copy always use the
 * same language. Optional fields are only added when supplied.
 */
export function buildChallengeRequest(options: ChallengeRequestOptions): ChallengeRequest {
  const locale = normalizeLocale(options.locale);
  const signals = collectSignals(options.telemetryLevel ?? 'full');
  const request: ChallengeRequest = {
    apiVersion: API_VERSION,
    scene: options.scene,
    locale,
    client: {
      sdkVersion: SDK_VERSION,
      timezone: signals.timezone,
      language: locale,
      signals,
    },
  };
  if (options.siteKey) request.siteKey = options.siteKey;
  if (options.theme) request.theme = options.theme;
  if (options.preferredType) request.preferredType = options.preferredType;
  if (options.preferredRecipe) request.preferredRecipe = options.preferredRecipe;
  return request;
}

export interface PostJsonOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * POST JSON with a 15 s timeout, same-origin credentials and normalised errors.
 * Custom headers are merged over the protocol defaults.
 */
export async function postJson<T = unknown>(
  url: string,
  body: unknown,
  options: PostJsonOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = (): void => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(options.headers ?? {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new KestrelRequestError(
          'KESTREL_TIMEOUT',
          'The verification request timed out.',
          { transport: true, cause: error },
        );
      }
      if (options.signal?.aborted) {
        throw new KestrelRequestError('KESTREL_ABORTED', 'The request was cancelled.', {
          transport: true,
          cause: error,
        });
      }
      throw new KestrelRequestError('KESTREL_NETWORK_ERROR', 'The verification request failed.', {
        transport: true,
        cause: error,
      });
    }

    let text = '';
    try {
      text = await response.text();
    } catch (error) {
      if (timedOut) {
        throw new KestrelRequestError(
          'KESTREL_TIMEOUT',
          'The verification request timed out.',
          { transport: true, cause: error },
        );
      }
      throw new KestrelRequestError('KESTREL_NETWORK_ERROR', 'The response could not be read.', {
        transport: true,
        cause: error,
      });
    }

    let payload: unknown;
    let parsed = false;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
        parsed = true;
      } catch {
        parsed = false;
      }
    }

    if (!response.ok) {
      const errorBody = parsed && isRecord(payload) ? payload : {};
      const code =
        typeof errorBody.code === 'string' && errorBody.code.length > 0
          ? errorBody.code
          : `HTTP_${response.status}`;
      const message =
        typeof errorBody.message === 'string' && errorBody.message.length > 0
          ? errorBody.message
          : `The verification service responded with HTTP ${response.status}.`;
      throw new KestrelRequestError(code, message, {
        status: response.status,
        requestId:
          typeof errorBody.requestId === 'string' ? errorBody.requestId : undefined,
        transport: false,
      });
    }

    if (!parsed) {
      throw new KestrelRequestError(
        'KESTREL_BAD_RESPONSE',
        'The verification service returned an unexpected response.',
        { status: response.status, transport: true },
      );
    }

    return payload as T;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function requestChallenge(
  apiBase: string,
  request: ChallengeRequest,
  options: Omit<PostJsonOptions, 'timeoutMs'> = {},
): Promise<unknown> {
  return postJson<unknown>(buildApiUrl(apiBase, '/v1/challenge'), request, options);
}

export async function requestVerify(
  apiBase: string,
  request: VerifyRequest,
  options: Omit<PostJsonOptions, 'timeoutMs'> = {},
): Promise<unknown> {
  return postJson<unknown>(buildApiUrl(apiBase, '/v1/verify'), request, options);
}
