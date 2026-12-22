import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildChallengeRequest,
  DEFAULT_REQUEST_TIMEOUT_MS,
  MAX_REQUEST_TIMEOUT_MS,
  MIN_REQUEST_TIMEOUT_MS,
  normalizePostJsonTimeoutMs,
  normalizeRequestTimeoutMs,
  REQUEST_TIMEOUT_MS,
  requestChallenge,
  requestVerify,
} from '../src/client';
import type { KestrelCaptchaProps, TelemetryLevel, VerifyRequest } from '../src/types';

function jsonResponse(payload: unknown): {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
} {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Fetch stub that never resolves until its AbortSignal fires (like a hung network). */
function hangingFetch(): ReturnType<typeof vi.fn> {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        const onAbort = (): void => {
          const error = new Error('The operation was aborted.');
          error.name = 'AbortError';
          reject(error);
        };
        if (signal?.aborted) onAbort();
        else signal?.addEventListener('abort', onAbort, { once: true });
      }),
  );
}

const verifyBody: VerifyRequest = {
  apiVersion: '1.0',
  challengeId: 'ch_1',
  answer: { kind: 'number', value: 3 },
  telemetry: {
    schema: 'track.v1',
    durationMs: 0,
    pointer: [],
    clicks: [],
    signals: {},
    locale: 'zh-CN',
  },
};

describe('buildChallengeRequest', () => {
  it('sends the normalised prop locale as request.locale and client.language', () => {
    const zh = buildChallengeRequest({ scene: 'login', locale: 'zh-CN' });
    expect(zh.apiVersion).toBe('1.0');
    expect(zh.scene).toBe('login');
    expect(zh.locale).toBe('zh-CN');
    expect(zh.client.language).toBe('zh-CN');
    expect(zh.client.sdkVersion).toBe('2.0.1');

    const en = buildChallengeRequest({ scene: 'login', locale: 'en-US' });
    expect(en.locale).toBe('en-US');
    expect(en.client.language).toBe('en-US');
  });

  it('normalises fallback and alias locale tags the same way as the copy table', () => {
    expect(buildChallengeRequest({ scene: 'login' }).locale).toBe('zh-CN');
    expect(buildChallengeRequest({ scene: 'login', locale: '' }).locale).toBe('zh-CN');
    expect(buildChallengeRequest({ scene: 'login', locale: 'zh-TW' }).locale).toBe('zh-CN');
    expect(buildChallengeRequest({ scene: 'login', locale: 'fr-FR' }).locale).toBe('zh-CN');
    expect(buildChallengeRequest({ scene: 'login', locale: 'en-GB' }).locale).toBe('en-US');
    expect(buildChallengeRequest({ scene: 'login', locale: 'en_us' }).client.language).toBe(
      'en-US',
    );
  });

  it('omits optional fields unless they are supplied', () => {
    const bare = buildChallengeRequest({ scene: 'login', locale: 'zh-CN' });
    expect('siteKey' in bare).toBe(false);
    expect('theme' in bare).toBe(false);
    expect('preferredType' in bare).toBe(false);
    expect('preferredRecipe' in bare).toBe(false);

    const full = buildChallengeRequest({
      scene: 'login',
      locale: 'en-US',
      siteKey: 'site_1',
      theme: 'ridge-dawn',
      preferredType: 'ROTATE',
      preferredRecipe: 'rotate-align',
    });
    expect(full.siteKey).toBe('site_1');
    expect(full.theme).toBe('ridge-dawn');
    expect(full.preferredType).toBe('ROTATE');
    expect(full.preferredRecipe).toBe('rotate-align');
  });

  it('honours telemetryLevel when collecting client signals', () => {
    const minimal = buildChallengeRequest({
      scene: 'login',
      locale: 'zh-CN',
      telemetryLevel: 'minimal',
    });
    expect(Object.keys(minimal.client.signals).sort()).toEqual([
      'language',
      'timezone',
      'webdriver',
    ]);
    const full = buildChallengeRequest({ scene: 'login', locale: 'zh-CN' });
    expect(typeof full.client.signals.timezone).toBe('string');
    expect(full.client.timezone).toBe(full.client.signals.timezone);
  });

  it('sends empty signals, a neutral timezone and no automation hints when off', () => {
    vi.stubGlobal('navigator', {
      webdriver: true,
      language: 'de-DE',
      languages: ['de-DE'],
      platform: 'Linux',
      hardwareConcurrency: 8,
      maxTouchPoints: 5,
      cookieEnabled: true,
    });
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 2,
      __playwright__: true,
      __playwright__binding__: () => 'x',
    });
    vi.stubGlobal('screen', { width: 1920, height: 1080 });

    const request = buildChallengeRequest({
      scene: 'login',
      locale: 'en-US',
      telemetryLevel: 'off',
    });
    expect(request.apiVersion).toBe('1.0');
    expect(request.locale).toBe('en-US');
    expect(request.client).toEqual({
      sdkVersion: '2.0.1',
      timezone: 'UTC',
      language: 'en-US',
      signals: {},
    });
    expect(request.client.signals.automationHints).toBeUndefined();
    // Challenge requests never carry the verify-only privacy marker.
    expect('privacyMode' in request).toBe(false);
    expect('privacyMode' in request.client).toBe(false);
    expect(JSON.stringify(request)).not.toMatch(
      /automationHints|playwright|webdriver|hardwareConcurrency|de-DE|innerWidth|privacyMode/,
    );
  });

  it('keeps off and requestTimeoutMs in the exported prop/type surface', () => {
    const level: TelemetryLevel = 'off';
    const props: KestrelCaptchaProps = { telemetryLevel: level, requestTimeoutMs: 45000 };
    expect(props.telemetryLevel).toBe('off');
    expect(props.requestTimeoutMs).toBe(45000);
  });

  it('does not read navigator/window/screen/Intl for off challenge requests', () => {
    const names = ['navigator', 'window', 'screen'] as const;
    const descriptors = new Map<string, PropertyDescriptor | undefined>();
    for (const name of names) {
      descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw new Error(`${name} must not be read in off telemetry`);
        },
      });
    }
    const intlSpy = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('Intl must not be read in off telemetry');
    });
    try {
      const request = buildChallengeRequest({
        scene: 'login',
        locale: 'zh-CN',
        telemetryLevel: 'off',
      });
      expect(request.client.signals).toEqual({});
      expect(request.client.timezone).toBe('UTC');
      expect(request.client.language).toBe('zh-CN');
      expect(request.apiVersion).toBe('1.0');
    } finally {
      intlSpy.mockRestore();
      for (const [name, descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });
});

describe('request timeout configuration', () => {
  it('exposes the 15 s client default and the 30 s validated component default', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(15000);
    expect(DEFAULT_REQUEST_TIMEOUT_MS).toBe(30000);
    expect(MIN_REQUEST_TIMEOUT_MS).toBe(1000);
    expect(MAX_REQUEST_TIMEOUT_MS).toBe(120000);
    expect(normalizeRequestTimeoutMs(undefined)).toBe(30000);
    expect(normalizeRequestTimeoutMs(null)).toBe(30000);
    expect(normalizeRequestTimeoutMs(1000)).toBe(1000);
    expect(normalizeRequestTimeoutMs(120000)).toBe(120000);
    for (const invalid of [999, 120001, 0, -1, Number.NaN, Infinity, -Infinity, '5000', {}]) {
      expect(normalizeRequestTimeoutMs(invalid)).toBe(30000);
      expect(normalizePostJsonTimeoutMs(invalid)).toBe(15000);
    }
    expect(normalizePostJsonTimeoutMs(undefined)).toBe(15000);
    expect(normalizePostJsonTimeoutMs(null)).toBe(15000);
    expect(normalizePostJsonTimeoutMs(1000)).toBe(1000);
    expect(normalizePostJsonTimeoutMs(120000)).toBe(120000);
  });

  it('falls back to 15000 ms for an invalid raw postJson timeout instead of firing immediately', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const request = buildChallengeRequest({
      scene: 'login',
      locale: 'zh-CN',
      telemetryLevel: 'off',
    });
    let settled = false;
    const pending = requestChallenge('/kestrel', request, { timeoutMs: 0 });
    void pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    const assertion = expect(pending).rejects.toMatchObject({ code: 'KESTREL_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(14999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('applies a custom timeoutMs to challenge requests and throws KESTREL_TIMEOUT', async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal('fetch', fetchMock);
    const request = buildChallengeRequest({
      scene: 'login',
      locale: 'zh-CN',
      telemetryLevel: 'off',
    });

    let settled = false;
    const pending = requestChallenge('/kestrel', request, { timeoutMs: 1234 });
    void pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    const assertion = expect(pending).rejects.toMatchObject({
      code: 'KESTREL_TIMEOUT',
      transport: true,
    });

    await vi.advanceTimersByTimeAsync(1233);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('applies a custom timeoutMs to verify requests and throws KESTREL_TIMEOUT', async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal('fetch', fetchMock);

    let settled = false;
    const pending = requestVerify('/kestrel', verifyBody, { timeoutMs: 2000 });
    void pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    const assertion = expect(pending).rejects.toMatchObject({
      code: 'KESTREL_TIMEOUT',
      transport: true,
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe('/kestrel/v1/verify');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the 15 s default when endpoint helpers omit timeoutMs', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const request = buildChallengeRequest({
      scene: 'login',
      locale: 'zh-CN',
      telemetryLevel: 'off',
    });

    let settled = false;
    const pending = requestChallenge('/kestrel', request);
    void pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    const assertion = expect(pending).rejects.toMatchObject({ code: 'KESTREL_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(14999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
  });

  it('preserves external AbortSignal cancellation with a custom timeout and cleans the timer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const controller = new AbortController();
    const pending = requestVerify('/kestrel', verifyBody, {
      signal: controller.signal,
      timeoutMs: 120000,
    });
    const assertion = expect(pending).rejects.toMatchObject({
      code: 'KESTREL_ABORTED',
      transport: true,
    });
    await vi.advanceTimersByTimeAsync(50);
    controller.abort();
    await assertion;
    expect(vi.getTimerCount()).toBe(0);

    // An already-aborted signal also reports KESTREL_ABORTED and leaves no timer.
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      requestChallenge(
        '/kestrel',
        buildChallengeRequest({ scene: 'login', telemetryLevel: 'off' }),
        {
          signal: preAborted.signal,
          timeoutMs: 45000,
        },
      ),
    ).rejects.toMatchObject({ code: 'KESTREL_ABORTED', transport: true });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('requestChallenge locale transport', () => {
  it('posts the normalized locale in the JSON body', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ apiVersion: '1.0', decision: 'ALLOW', ticket: 'tk_1', expiresIn: 120 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const request = buildChallengeRequest({ scene: 'login', locale: 'en-US' });
    await requestChallenge('/kestrel/', request);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/kestrel/v1/challenge');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.locale).toBe('en-US');
    expect(body.client).toMatchObject({ language: 'en-US', sdkVersion: '2.0.1' });
    expect(body.preferredType).toBeUndefined();
    expect(body.theme).toBeUndefined();
  });
});
