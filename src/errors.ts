/**
 * Options accepted by the `KestrelRequestError` constructor. Every field is
 * optional so local validation errors only need a code and message, while
 * HTTP failures can also carry status, request id and transport metadata.
 */
export interface KestrelRequestErrorOptions {
  /** HTTP status when the error came from a server response. */
  status?: number;
  /** Server request id, when present. */
  requestId?: string;
  /**
   * True for transport-level problems (network, timeout, malformed response).
   * The component emits `error` for these and `failed` for structured rejections.
   */
  transport?: boolean;
  /** Original exception (network failure, abort reason, parse error) for debugging. */
  cause?: unknown;
}

/**
 * Normalised request error used across the SDK. `code` is either a Kestrel
 * error code from the protocol or one of the local KESTREL_* transport codes.
 *
 * `transport` drives how the component reports a failure: `true` emits the
 * `error` event (network, timeout, cancellation or malformed response), while
 * `false` emits `failed` (structured server rejection or local validation).
 * `KESTREL_ABORTED` is a transport error but is treated as an expected
 * cancellation when a request is superseded or the widget unmounts.
 */
export class KestrelRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  /** True for transport-level failures (see class documentation). */
  readonly transport: boolean;

  constructor(code: string, message: string, options: KestrelRequestErrorOptions = {}) {
    super(message);
    this.name = 'KestrelRequestError';
    this.code = code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.transport = options.transport ?? false;
    // Only define `cause` when supplied, so it is absent rather than `undefined`.
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}
