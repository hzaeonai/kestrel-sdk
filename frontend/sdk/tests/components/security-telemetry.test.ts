// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import {
  fireClick,
  fireKey,
  firePointer,
  flushAsync,
  installDomShims,
  setRect,
} from '../helpers/dom';
import { installFetchHarness, type FetchHarness } from '../helpers/fetch';
import {
  PIXEL_PNG,
  challengePayload,
  passPayload,
  type ChallengeRequestBody,
  type VerifyRequestBody,
} from '../helpers/fixtures';

installDomShims();

let cleanup: (() => void) | null = null;
let harness: FetchHarness | null = null;

function mountCaptcha(props: KestrelCaptchaProps = {}) {
  const mounted = mount(KestrelCaptcha, { props, attachTo: document.body });
  cleanup = () => mounted.unmount();
  return mounted;
}

function api(current: ReturnType<typeof mountCaptcha>): KestrelCaptchaExpose {
  return current.vm as unknown as KestrelCaptchaExpose;
}

function setWindowFlag(name: string, value: unknown): void {
  (window as unknown as Record<string, unknown>)[name] = value;
}

afterEach(() => {
  cleanup?.();
  cleanup = null;
  harness = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (window as unknown as Record<string, unknown>).__playwright__;
  delete (window as unknown as Record<string, unknown>).__webdriver_evaluate;
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('KestrelCaptcha security integration', () => {
  it.each([
    ['remote https', 'https://evil.example/background.png'],
    ['protocol-relative', '//evil.example/background.png'],
    ['SVG data URL', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='],
    ['javascript URL', 'javascript:alert(document.domain)'],
  ])(
    'rejects a challenge with a %s image instead of rendering an <img>',
    async (_label, badUrl) => {
      harness = installFetchHarness();
      const w = mountCaptcha({ autoLoad: true });
      await flushAsync();

      harness.respond(0, challengePayload('click', { images: { background: badUrl } }));
      await flushAsync();

      expect(w.emitted('error')).toEqual([
        [{ code: 'KESTREL_BAD_RESPONSE', message: expect.any(String) }],
      ]);
      expect(w.emitted('failed')).toBeUndefined();
      expect(w.emitted('loaded')).toBeUndefined();
      expect(w.find('.k-canvas').exists()).toBe(false);
      expect(w.findAll('img')).toHaveLength(0);
      expect(w.find('.k-error-panel').exists()).toBe(true);
      expect(w.find('.k-error-panel').attributes('role')).toBe('alert');
      expect(document.body.innerHTML).not.toContain('evil.example');
      expect(document.body.innerHTML).not.toContain('javascript:alert');
      expect(document.body.innerHTML).not.toContain('PHN2Zz48L3N2Zz4');
      expect(api(w).getState()).toMatchObject({
        status: 'error',
        challengeId: null,
        error: { code: 'KESTREL_BAD_RESPONSE' },
      });
    },
  );

  it('rejects a challenge whose optional inner image is not a raster data URL', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('rotate', {
        images: { background: PIXEL_PNG, inner: 'https://evil.example/inner.png' },
      }),
    );
    await flushAsync();

    expect(w.emitted('error')).toEqual([
      [{ code: 'KESTREL_BAD_RESPONSE', message: expect.any(String) }],
    ]);
    expect(w.findAll('img')).toHaveLength(0);
    expect(w.find('.k-canvas--rotate').exists()).toBe(false);
    expect(document.body.innerHTML).not.toContain('evil.example');
  });
});

describe('KestrelCaptcha telemetry integration', () => {
  it('number-pad keyboard activation emits a click sample at the key centre with positive durationMs', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_num', params: { maxValue: 4 } }),
    );
    await flushAsync();

    const root = w.find('.k-number').element;
    const third = w.find('[data-value="3"]').element;
    setRect(root, { left: 0, top: 0, width: 400, height: 300 });
    setRect(third, { left: 100, top: 200, width: 50, height: 50 });

    firePointer(root, 'pointermove', { clientX: 200, clientY: 150 });
    fireClick(third, { detail: 0, clientX: 0, clientY: 0 });
    await flushAsync();

    expect(harness.calls).toHaveLength(2);
    const verify = harness.calls[1].body as unknown as VerifyRequestBody;
    expect(verify.answer).toEqual({ kind: 'number', value: 3 });
    expect(verify.telemetry.schema).toBe('track.v1');
    expect(verify.telemetry.pointer).toEqual([{ x: 0.5, y: 0.5, t: expect.any(Number) }]);
    expect(verify.telemetry.pointer[0].t).toBeGreaterThanOrEqual(0);
    expect(verify.telemetry.clicks).toHaveLength(1);
    expect(verify.telemetry.clicks[0].n).toBe(1);
    expect(verify.telemetry.clicks[0].x).toBeCloseTo(125 / 400, 6);
    expect(verify.telemetry.clicks[0].y).toBeCloseTo(225 / 300, 6);
    expect(verify.telemetry.clicks[0].x).toBeGreaterThan(0);
    expect(verify.telemetry.clicks[0].y).toBeGreaterThan(0);
    expect(verify.telemetry.clicks[0].t).toBeGreaterThanOrEqual(0);
    expect(verify.telemetry.durationMs).toBeGreaterThan(0);
    expect(verify.telemetry.durationMs).toBeGreaterThanOrEqual(
      verify.telemetry.clicks[0].t as number,
    );
    expect('privacyMode' in verify.telemetry).toBe(false);
  });

  it('full telemetry forwards automationHints to challenge and verify without privacyMode', async () => {
    setWindowFlag('__playwright__', true);
    setWindowFlag('__webdriver_evaluate', () => undefined);
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, telemetryLevel: 'full' });
    await flushAsync();

    const challenge = harness.calls[0].body as unknown as ChallengeRequestBody;
    expect(challenge.client.signals.automationHints).toEqual(['playwright', 'webdriver-globals']);

    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_full', params: { maxValue: 3 } }),
    );
    await flushAsync();
    await w.find('[data-value="2"]').trigger('click');
    await flushAsync();

    const verify = harness.calls[1].body as unknown as VerifyRequestBody;
    expect(verify.telemetry.signals.automationHints).toEqual(['playwright', 'webdriver-globals']);
    expect('privacyMode' in verify.telemetry).toBe(false);
    expect(verify.telemetry.durationMs).toBeGreaterThan(0);
    expect(verify.telemetry.clicks).toHaveLength(1);
  });

  it('minimal telemetry keeps only webdriver/language/timezone and no privacyMode', async () => {
    setWindowFlag('__playwright__', true);
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, telemetryLevel: 'minimal' });
    await flushAsync();

    const challenge = harness.calls[0].body as unknown as ChallengeRequestBody;
    expect(Object.keys(challenge.client.signals).sort()).toEqual([
      'language',
      'timezone',
      'webdriver',
    ]);
    expect(challenge.client.signals.automationHints).toBeUndefined();

    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_minimal', params: { maxValue: 3 } }),
    );
    await flushAsync();
    firePointer(w.find('.k-number').element, 'pointermove', { clientX: 10, clientY: 10 });
    await w.find('[data-value="1"]').trigger('click');
    await flushAsync();

    const verify = harness.calls[1].body as unknown as VerifyRequestBody;
    expect(Object.keys(verify.telemetry.signals).sort()).toEqual([
      'language',
      'timezone',
      'webdriver',
    ]);
    expect(verify.telemetry.signals.automationHints).toBeUndefined();
    expect('privacyMode' in verify.telemetry).toBe(false);
    expect(verify.telemetry.durationMs).toBeGreaterThan(0);
    expect(verify.telemetry.clicks).toHaveLength(1);
  });

  it('telemetryLevel="off" drops pointer/click samples and sends the empty privacy envelope', async () => {
    vi.useFakeTimers();
    setWindowFlag('__playwright__', true);
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, telemetryLevel: 'off' });
    await flushAsync();

    const challenge = harness.calls[0].body as unknown as ChallengeRequestBody;
    expect(challenge.client).toEqual({
      sdkVersion: '2.0.1',
      timezone: 'UTC',
      language: 'zh-CN',
      signals: {},
    });
    expect('privacyMode' in harness.calls[0].body).toBe(false);
    expect(JSON.stringify(harness.calls[0].body)).not.toMatch(
      /playwright|webdriver|automationHints|innerWidth|hardwareConcurrency|privacyMode/,
    );

    harness.respond(0, challengePayload('click', { challengeId: 'ch_off', expiresIn: 30 }));
    await flushAsync();
    const canvas = w.find('.k-canvas--click').element;
    setRect(canvas, { left: 0, top: 0, width: 200, height: 100 });
    firePointer(canvas, 'pointerdown', { clientX: 20, clientY: 20 });
    firePointer(canvas, 'pointermove', { clientX: 60, clientY: 30 });
    fireKey(canvas, 'ArrowRight');
    fireKey(canvas, 'Enter');
    await flushAsync();
    await vi.advanceTimersByTimeAsync(180);
    await flushAsync();

    expect(harness.calls).toHaveLength(2);
    const verify = harness.calls[1].body as unknown as VerifyRequestBody;
    expect(verify.answer).toEqual({ kind: 'click', points: [{ x: 5200, y: 5000 }] });
    expect(verify.telemetry).toEqual({
      schema: 'track.v1',
      privacyMode: 'off',
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: {},
      locale: 'zh-CN',
    });
    expect(JSON.stringify(verify.telemetry)).not.toMatch(/playwright|webdriver|automationHints/);

    harness.respond(1, passPayload({ ticket: 'tk_off' }));
    await flushAsync();
    expect(api(w).getTicket()).toBe('tk_off');
  });
});
