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
  cause?: unknown;
}

/**
 * Normalised request error used across the SDK. `code` is either a Kestrel
 * error code from the protocol or one of the local KESTREL_* transport codes.
 */
export class KestrelRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly transport: boolean;

  constructor(code: string, message: string, options: KestrelRequestErrorOptions = {}) {
    super(message);
    this.name = 'KestrelRequestError';
    this.code = code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.transport = options.transport ?? false;
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}
