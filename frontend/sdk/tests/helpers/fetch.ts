/**
 * Controllable `fetch` harness: every request returns a deferred JSON response
 * and exposes its parsed request body and AbortSignal. By default an aborted
 * signal rejects with an AbortError (like real fetch); pass `honorAbort: false`
 * to resolve a superseded request late and prove the epoch guard discards it.
 */
import { vi } from 'vitest';

export interface JsonResponseInit {
  ok?: boolean;
  status?: number;
}

export function abortError(): Error {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

/** Minimal Response shape consumed by `postJson` (ok/status/text). */
export function jsonResponse(payload: unknown, init: JsonResponseInit = {}): Response {
  const status = init.status ?? 200;
  return {
    ok: init.ok ?? (status >= 200 && status < 300),
    status,
    text: async () => JSON.stringify(payload),
  } as unknown as Response;
}

export interface RecordedCall {
  url: string;
  init: RequestInit;
  signal: AbortSignal | undefined;
  body: Record<string, unknown>;
  settled: boolean;
  resolve: (payload: unknown, init?: JsonResponseInit) => void;
  reject: (error?: unknown) => void;
}

export interface FetchHarness {
  fetchMock: ReturnType<typeof vi.fn>;
  calls: RecordedCall[];
  /** Resolve the nth request (in call order) with a JSON payload. */
  respond: (index: number, payload: unknown, init?: JsonResponseInit) => void;
}

export function installFetchHarness(options: { honorAbort?: boolean } = {}): FetchHarness {
  const calls: RecordedCall[] = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    } catch {
      body = {};
    }
    let resolvePromise!: (response: Response) => void;
    let rejectPromise!: (error: unknown) => void;
    const promise = new Promise<Response>((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });
    const call: RecordedCall = {
      url,
      init: init ?? {},
      signal: init?.signal ?? undefined,
      body,
      settled: false,
      resolve(payload, responseInit) {
        if (call.settled) return;
        call.settled = true;
        resolvePromise(jsonResponse(payload, responseInit));
      },
      reject(error) {
        if (call.settled) return;
        call.settled = true;
        rejectPromise(error ?? abortError());
      },
    };
    calls.push(call);

    const signal = init?.signal;
    if (signal && options.honorAbort !== false) {
      const onAbort = (): void => call.reject(abortError());
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    return promise;
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    fetchMock,
    calls,
    respond(index, payload, init) {
      const call = calls[index];
      if (!call) throw new Error(`No fetch call recorded at index ${index}`);
      call.resolve(payload, init);
    },
  };
}
