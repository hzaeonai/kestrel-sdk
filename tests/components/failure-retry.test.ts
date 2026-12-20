// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import { fireKey, flushAsync, installDomShims } from '../helpers/dom';
import { installFetchHarness, type FetchHarness } from '../helpers/fetch';
import { apiErrorPayload, challengePayload, type ChallengeRequestBody } from '../helpers/fixtures';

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

async function selectByKeyboard(current: ReturnType<typeof mountCaptcha>): Promise<void> {
  fireKey(current.find('.k-canvas--click').element, 'Enter');
  await flushAsync();
  await vi.advanceTimersByTimeAsync(180);
  await flushAsync();
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
  harness = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('KestrelCaptcha failure and retry flows', () => {
  it('load transport error shows an alert and waits for manual retry (no auto loop)', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();

    harness.calls[0].reject(new TypeError('Failed to fetch'));
    await flushAsync();

    expect(w.emitted('error')).toEqual([
      [{ code: 'KESTREL_NETWORK_ERROR', message: expect.any(String) }],
    ]);
    expect(w.emitted('failed')).toBeUndefined();
    expect(w.find('.k-error-panel').exists()).toBe(true);
    expect(w.find('.k-error-panel').attributes('role')).toBe('alert');
    expect(w.find('.k-error-message').text().length).toBeGreaterThan(0);
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('error');
    expect(w.find('.k-retry').attributes('type')).toBe('button');
    expect(w.find('.k-retry').text()).toBe('重试');
    expect(api(w).getState().error?.code).toBe('KESTREL_NETWORK_ERROR');

    await vi.advanceTimersByTimeAsync(5000);
    await flushAsync();
    expect(harness.calls).toHaveLength(1);
    expect(w.find('.k-retry').exists()).toBe(true);

    await w.find('.k-retry').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    harness.respond(1, challengePayload('click', { challengeId: 'ch_after_retry' }));
    await flushAsync();
    expect(w.emitted('loaded')).toHaveLength(1);
    expect(w.find('.k-canvas--click').exists()).toBe(true);
    expect(w.find('.k-error-panel').exists()).toBe(false);
  });

  it('verify mismatch emits failed, keeps the stage under an alert and auto-retries after 900 ms', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_fail', expiresIn: 45 }));
    await flushAsync();
    await selectByKeyboard(w);
    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[1].url).toBe('/v1/verify');

    harness.respond(1, apiErrorPayload('KESTREL_MISMATCH'), { ok: false, status: 400 });
    await flushAsync();

    expect(w.emitted('failed')).toEqual([
      [{ code: 'KESTREL_MISMATCH', message: expect.any(String) }],
    ]);
    expect(w.emitted('error')).toBeUndefined();
    expect(w.find('.k-overlay[role="alert"]').exists()).toBe(true);
    expect(w.find('.k-overlay__message').text().length).toBeGreaterThan(0);
    expect(w.find('.k-overlay__auto').exists()).toBe(true);
    expect(w.find('.k-overlay__auto').attributes('role')).toBe('status');
    expect(w.find('.k-overlay__auto').text()).toContain('正在换一题');
    expect(w.find('.k-retry').exists()).toBe(false);
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('error');
    expect(api(w).getState().answer).toBeNull();
    expect(api(w).getState().challengeId).toBe('ch_fail');

    await vi.advanceTimersByTimeAsync(899);
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    expect(w.find('.k-overlay__auto').exists()).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    await flushAsync();
    expect(harness.calls).toHaveLength(3);
    expect((harness.calls[2].body as unknown as ChallengeRequestBody).scene).toBe('login');
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('loading');

    harness.respond(
      2,
      challengePayload('click', { challengeId: 'ch_after_mismatch', expiresIn: 20 }),
    );
    await flushAsync();
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('ready');
    expect(api(w).getState().challengeId).toBe('ch_after_mismatch');
    expect(w.emitted('loaded')).toHaveLength(2);
    expect(w.emitted('failed')).toHaveLength(1);
  });

  it('blocked verify rejection enters blocked, never auto-loops and offers manual retry', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_blocked', expiresIn: 45 }));
    await flushAsync();
    await selectByKeyboard(w);

    harness.respond(1, apiErrorPayload('KESTREL_RATE_LIMITED'), { ok: false, status: 429 });
    await flushAsync();

    expect(w.emitted('failed')).toEqual([
      [{ code: 'KESTREL_RATE_LIMITED', message: expect.any(String) }],
    ]);
    expect(w.emitted('error')).toBeUndefined();
    expect(api(w).getState().status).toBe('blocked');
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('blocked');
    expect(w.find('.k-overlay[role="alert"]').exists()).toBe(true);
    expect(w.find('.k-retry').exists()).toBe(true);
    expect(w.find('.k-overlay__auto').exists()).toBe(false);

    await vi.advanceTimersByTimeAsync(3000);
    await flushAsync();
    expect(harness.calls).toHaveLength(2);

    await w.find('.k-retry').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(3);
    harness.respond(2, challengePayload('click', { challengeId: 'ch_unblocked', expiresIn: 30 }));
    await flushAsync();
    expect(api(w).getState()).toMatchObject({
      status: 'ready',
      challengeId: 'ch_unblocked',
      error: null,
    });
  });

  it('local TTL expiry emits KESTREL_EXPIRED, locks the expired answer and auto-loads a new challenge', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_ttl', expiresIn: 3 }));
    await flushAsync();
    expect(api(w).getState().secondsRemaining).toBe(3);

    await vi.advanceTimersByTimeAsync(750);
    await flushAsync();
    expect(api(w).getState().secondsRemaining).toBe(3);
    await vi.advanceTimersByTimeAsync(500);
    await flushAsync();
    expect(api(w).getState().secondsRemaining).toBe(2);
    expect(w.find('[role="timer"]').text()).toContain('2 秒');

    await vi.advanceTimersByTimeAsync(1750);
    await flushAsync();
    expect(w.emitted('failed')).toEqual([
      [{ code: 'KESTREL_EXPIRED', message: expect.any(String) }],
    ]);
    expect(api(w).getState()).toMatchObject({
      status: 'error',
      secondsRemaining: 0,
      answer: null,
      error: { code: 'KESTREL_EXPIRED' },
    });
    expect(w.find('.k-overlay[role="alert"]').exists()).toBe(true);
    expect(w.find('.k-overlay__auto').exists()).toBe(true);

    // The expired stage stays locked: a late keyboard selection sends no verify request.
    fireKey(w.find('.k-canvas--click').element, 'Enter');
    await flushAsync();
    await vi.advanceTimersByTimeAsync(200);
    await flushAsync();
    expect(harness.calls).toHaveLength(1);

    // Auto-refresh after the 900 ms pause replaces the challenge.
    await vi.advanceTimersByTimeAsync(900);
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    harness.respond(1, challengePayload('click', { challengeId: 'ch_ttl_next', expiresIn: 5 }));
    await flushAsync();
    expect(api(w).getState()).toMatchObject({
      status: 'ready',
      challengeId: 'ch_ttl_next',
      error: null,
      secondsRemaining: 5,
    });
  });

  it('verify timeout (custom requestTimeoutMs) routes to a transport error and an alert overlay', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, requestTimeoutMs: 3000 });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_timeout', params: { maxValue: 2 } }),
    );
    await flushAsync();
    await w.find('[data-value="1"]').trigger('click');
    await flushAsync();
    expect(w.find('.k-overlay--busy').exists()).toBe(true);

    await vi.advanceTimersByTimeAsync(2999);
    await flushAsync();
    expect(api(w).getState().status).toBe('verifying');

    await vi.advanceTimersByTimeAsync(1);
    await flushAsync();
    expect(w.emitted('error')).toEqual([
      [{ code: 'KESTREL_TIMEOUT', message: expect.any(String) }],
    ]);
    expect(w.emitted('failed')).toBeUndefined();
    expect(api(w).getState().status).toBe('error');
    expect(w.find('.k-overlay[role="alert"]').exists()).toBe(true);
    expect(w.find('.k-retry').exists()).toBe(true);
    expect(harness.calls[1].signal?.aborted).toBe(true);
  });
});
