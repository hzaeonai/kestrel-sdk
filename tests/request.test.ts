import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildChallengeRequest, requestChallenge } from '../src/client';

function jsonResponse(payload: unknown): { ok: boolean; status: number; text: () => Promise<string> } {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildChallengeRequest', () => {
  it('sends the normalised prop locale as request.locale and client.language', () => {
    const zh = buildChallengeRequest({ scene: 'login', locale: 'zh-CN' });
    expect(zh.apiVersion).toBe('1.0');
    expect(zh.scene).toBe('login');
    expect(zh.locale).toBe('zh-CN');
    expect(zh.client.language).toBe('zh-CN');
    expect(zh.client.sdkVersion).toBe('1.0.0');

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
    expect(buildChallengeRequest({ scene: 'login', locale: 'en_us' }).client.language).toBe('en-US');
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
    const minimal = buildChallengeRequest({ scene: 'login', locale: 'zh-CN', telemetryLevel: 'minimal' });
    expect(Object.keys(minimal.client.signals).sort()).toEqual(['language', 'timezone', 'webdriver']);
    const full = buildChallengeRequest({ scene: 'login', locale: 'zh-CN' });
    expect(typeof full.client.signals.timezone).toBe('string');
    expect(full.client.timezone).toBe(full.client.signals.timezone);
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
    expect(body.client).toMatchObject({ language: 'en-US', sdkVersion: '1.0.0' });
    expect(body.preferredType).toBeUndefined();
    expect(body.theme).toBeUndefined();
  });
});
