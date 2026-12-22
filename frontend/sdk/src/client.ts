/**
 * Transport layer for the two protocol endpoints: JSON POST, same-origin
 * credentials, a 15 s default timeout (overridable per request, and 30 s by
 * default from the component prop) and external AbortSignal cancellation.
 * Failures are normalised to `KestrelRequestError`; transport problems use
 * `transport: true` and HTTP error payloads keep the server's code/requestId
 * with `transport: false`.
 */
import { KestrelRequestError } from './errors';
import { normalizeLocale } from './i18n';
import { collectSignals, normalizeTelemetryLevel, OFF_TELEMETRY_TIMEZONE } from './telemetry';
import {
  API_VERSION,
  SDK_VERSION,
  type ChallengeRequest,
  type ChallengeType,
  type TelemetryLevel,
  type VerifyRequest,
} from './types';

/** Default request timeout (ms); exceeding it throws transport `KESTREL_TIMEOUT`. */
export const REQUEST_TIMEOUT_MS = 15000;
/** Default timeout (ms) for the component's `requestTimeoutMs` prop. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
/** Lowest accepted `requestTimeoutMs` value (ms). */
export const MIN_REQUEST_TIMEOUT_MS = 1000;
/** Highest accepted `requestTimeoutMs` value (ms). */
export const MAX_REQUEST_TIMEOUT_MS = 120000;

/**
 * Validate the component `requestTimeoutMs` prop: finite numbers in the
 * inclusive range 1000..120000 are kept, anything else (missing, non-numeric,
 * NaN/Infinity, out of range) falls back to `DEFAULT_REQUEST_TIMEOUT_MS`
 * (30000 ms). Direct `postJson`/endpoint callers use
 * `normalizePostJsonTimeoutMs`, whose fallback is the raw client default
 * (15000 ms).
 */
export function normalizeRequestTimeoutMs(value: unknown): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_REQUEST_TIMEOUT_MS &&
    value <= MAX_REQUEST_TIMEOUT_MS
    ? value
    : DEFAULT_REQUEST_TIMEOUT_MS;
}

/**
 * Validate a per-request `timeoutMs` for {@link postJson} and the endpoint
 * helpers. Same inclusive 1000..120000 bounds as the component prop, but an
 * omitted or invalid value falls back to the raw 15000 ms client default
 * instead of the 30000 ms component default.
 */
export function normalizePostJsonTimeoutMs(value: unknown): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_REQUEST_TIMEOUT_MS &&
    value <= MAX_REQUEST_TIMEOUT_MS
    ? value
    : REQUEST_TIMEOUT_MS;
}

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
  /**
   * `full` collects environment signals and automation hints; `minimal` keeps
   * only webdriver, language and timezone; `off` collects nothing and sends
   * `client.signals: {}` without reading environment APIs.
   */
  telemetryLevel?: TelemetryLevel;
}

/**
 * Build the `POST /v1/challenge` body from component props.
 *
 * The normalized locale is sent as both `request.locale` and
 * `request.client.language`, so server prompts and card copy always use the
 * same language. Optional fields are only added when supplied. With
 * `telemetryLevel: 'off'`, `client.signals` is `{}`, no environment API is
 * read (including `Intl`), and `client.timezone` uses the fixed neutral
 * placeholder `UTC` so the protocol envelope stays valid. Challenge requests
 * never include a `privacyMode` marker (only verify telemetry does).
 */
export function buildChallengeRequest(options: ChallengeRequestOptions): ChallengeRequest {
  const locale = normalizeLocale(options.locale);
  const level = normalizeTelemetryLevel(options.telemetryLevel);
  // Fresh signals per request; `off` returns `{}` without touching navigator,
  // screen, window or Intl. `full` is the default when no level is provided.
  const signals = collectSignals(level);
  const request: ChallengeRequest = {
    apiVersion: API_VERSION,
    scene: options.scene,
    locale,
    client: {
      sdkVersion: SDK_VERSION,
      // Full/minimal always include the collected timezone; off never collects
      // one, so keep the envelope valid with a fixed non-collected placeholder.
      timezone: signals.timezone ?? OFF_TELEMETRY_TIMEZONE,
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

/** Per-request transport options accepted by {@link postJson} and the endpoint helpers. */
export interface PostJsonOptions {
  /** Extra headers merged over `Accept` / `Content-Type` (custom keys win). */
  headers?: Record<string, string>;
  /** Caller cancellation signal; aborting yields `KESTREL_ABORTED`. */
  signal?: AbortSignal;
  /** Override the default 15-second timeout (ms). */
  timeoutMs?: number;
}

/** Narrow a JSON value to a plain (non-array, non-null) object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * POST JSON with a default 15 s timeout (`timeoutMs` overrides it), same-origin
 * credentials and normalized errors; custom headers merge over protocol
 * defaults. Timeout → `KESTREL_TIMEOUT`;
 * caller abort → `KESTREL_ABORTED`; non-2xx → `KestrelRequestError` with the
 * server code (or `HTTP_<status>`); missing/invalid 2xx JSON →
 * `KESTREL_BAD_RESPONSE`. Timer and abort listener are always cleaned up in
 * `finally`. Returns unvalidated JSON for the protocol parsers.
 */
export async function postJson<T = unknown>(
  url: string,
  body: unknown,
  options: PostJsonOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = normalizePostJsonTimeoutMs(options.timeoutMs);
  // A boolean flag distinguishes our own timeout from a caller abort, because
  // both surface as an AbortError from fetch.
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = (): void => controller.abort();
  if (options.signal) {
    // Handle an already-aborted signal explicitly: in that case the `abort`
    // event will never fire again, but fetch should still reject at once.
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    let response: Response;
    try {
      // `cache: 'no-store'` prevents browsers from replaying a cached
      // challenge or verify response for a one-time challenge.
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
      // Order matters: a timeout also aborts the signal, so check `timedOut`
      // before attributing the failure to the caller's signal.
      if (timedOut) {
        throw new KestrelRequestError('KESTREL_TIMEOUT', 'The verification request timed out.', {
          transport: true,
          cause: error,
        });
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
      // Reading the body can also fail (connection reset, abort mid-read);
      // apply the same timeout-vs-network classification as above.
      if (timedOut) {
        throw new KestrelRequestError('KESTREL_TIMEOUT', 'The verification request timed out.', {
          transport: true,
          cause: error,
        });
      }
      if (options.signal?.aborted) {
        throw new KestrelRequestError('KESTREL_ABORTED', 'The request was cancelled.', {
          transport: true,
          cause: error,
        });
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
        // Keep `parsed = false` so the status handling below can decide
        // whether this is a transport error (2xx) or an HTTP error payload.
        parsed = false;
      }
    }

    if (!response.ok) {
      // Error bodies are best-effort: fall back to synthetic `HTTP_<status>`
      // code/message when the server returned non-JSON or omitted fields.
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
        requestId: typeof errorBody.requestId === 'string' ? errorBody.requestId : undefined,
        transport: false,
      });
    }

    if (!parsed) {
      // A successful status with a missing or non-JSON body is a protocol
      // failure, not a structured server rejection.
      throw new KestrelRequestError(
        'KESTREL_BAD_RESPONSE',
        'The verification service returned an unexpected response.',
        { status: response.status, transport: true },
      );
    }

    return payload as T;
  } finally {
    // Always release the timer and the external listener, including on abort,
    // thrown HTTP errors and successful completion.
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * `POST {apiBase}/v1/challenge`; returns unvalidated JSON for
 * `parseChallengeResponse`. Accepts `headers`, `signal` and `timeoutMs`
 * (defaults to `REQUEST_TIMEOUT_MS` when omitted).
 */
export async function requestChallenge(
  apiBase: string,
  request: ChallengeRequest,
  options: PostJsonOptions = {},
): Promise<unknown> {
  return postJson<unknown>(buildApiUrl(apiBase, '/v1/challenge'), request, options);
}

/**
 * `POST {apiBase}/v1/verify`; returns unvalidated JSON for
 * `parseVerifyResponse`. Accepts `headers`, `signal` and `timeoutMs`
 * (defaults to `REQUEST_TIMEOUT_MS` when omitted).
 */
export async function requestVerify(
  apiBase: string,
  request: VerifyRequest,
  options: PostJsonOptions = {},
): Promise<unknown> {
  return postJson<unknown>(buildApiUrl(apiBase, '/v1/verify'), request, options);
}
