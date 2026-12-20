// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import { fireKey, flushAsync, installDomShims } from '../helpers/dom';
import { installFetchHarness, type FetchHarness, type RecordedCall } from '../helpers/fetch';
import {
  apiErrorPayload,
  challengePayload,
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

interface PropChangeCase {
  name: string;
  props: KestrelCaptchaProps;
  check: (call: RecordedCall) => void;
}

const propChanges: PropChangeCase[] = [
  {
    name: 'apiBase',
    props: { apiBase: '/v2' },
    check: (call) => expect(call.url).toBe('/v2/v1/challenge'),
  },
  {
    name: 'scene',
    props: { scene: 'checkout' },
    check: (call) => expect((call.body as unknown as ChallengeRequestBody).scene).toBe('checkout'),
  },
  {
    name: 'locale',
    props: { locale: 'en-US' },
    check: (call) => {
      const body = call.body as unknown as ChallengeRequestBody;
      expect(body.locale).toBe('en-US');
      expect(body.client.language).toBe('en-US');
    },
  },
  {
    name: 'theme',
    props: { theme: 'ridge-night' },
    check: (call) =>
      expect((call.body as unknown as ChallengeRequestBody).theme).toBe('ridge-night'),
  },
  {
    name: 'preferredType',
    props: { preferredType: 'ROTATE' },
    check: (call) =>
      expect((call.body as unknown as ChallengeRequestBody).preferredType).toBe('ROTATE'),
  },
  {
    name: 'preferredRecipe',
    props: { preferredRecipe: 'rotate-align' },
    check: (call) =>
      expect((call.body as unknown as ChallengeRequestBody).preferredRecipe).toBe('rotate-align'),
  },
  {
    name: 'telemetryLevel',
    props: { telemetryLevel: 'minimal' },
    check: (call) => {
      const signals = (call.body as unknown as ChallengeRequestBody).client.signals;
      expect(Object.keys(signals).sort()).toEqual(['language', 'timezone', 'webdriver']);
    },
  },
  {
    name: 'requestTimeoutMs',
    props: { requestTimeoutMs: 45000 },
    check: (call) => expect(call.signal).toBeDefined(),
  },
  {
    name: 'headers',
    props: { headers: { 'X-Scene': 'checkout' } },
    check: (call) =>
      expect((call.init.headers as Record<string, string>)['X-Scene']).toBe('checkout'),
  },
];

describe('KestrelCaptcha request epochs and concurrency', () => {
  it.each(propChanges)(
    'changing $name while loading aborts the old request and ignores its late challenge',
    async ({ props, check }) => {
      // Keep the aborted request resolvable so the stale-epoch guard itself is exercised.
      harness = installFetchHarness({ honorAbort: false });
      const w = mountCaptcha({ autoLoad: true });
      await flushAsync();
      const first = harness.calls[0];
      expect(first.signal?.aborted).toBe(false);

      await w.setProps(props);
      await flushAsync();

      expect(first.signal?.aborted).toBe(true);
      expect(harness.calls).toHaveLength(2);
      check(harness.calls[1]);

      harness.respond(0, challengePayload('click', { challengeId: 'ch_stale' }));
      await flushAsync();
      expect(w.emitted('loaded')).toBeUndefined();
      expect(api(w).getState()).toMatchObject({ status: 'loading', challengeId: null });

      harness.respond(1, challengePayload('click', { challengeId: 'ch_fresh' }));
      await flushAsync();
      expect(w.emitted('loaded')).toHaveLength(1);
      expect(w.emitted('loaded')![0][0]).toMatchObject({ challengeId: 'ch_fresh' });
      expect(api(w).getState().challengeId).toBe('ch_fresh');
    },
  );

  it('changing autoLoad to false aborts an in-flight load and drops to idle without reloading', async () => {
    harness = installFetchHarness({ honorAbort: false });
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    const first = harness.calls[0];

    await w.setProps({ autoLoad: false });
    await flushAsync();
    expect(first.signal?.aborted).toBe(true);
    expect(harness.calls).toHaveLength(1);
    expect(api(w).getState()).toMatchObject({ status: 'idle', challengeId: null });
    expect(w.find('.k-idle').exists()).toBe(true);

    harness.respond(0, challengePayload('click', { challengeId: 'ch_stale' }));
    await flushAsync();
    expect(api(w).getState().status).toBe('idle');
    expect(w.emitted('loaded')).toBeUndefined();

    await w.setProps({ autoLoad: true });
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    harness.respond(1, challengePayload('click', { challengeId: 'ch_fresh' }));
    await flushAsync();
    expect(api(w).getState().challengeId).toBe('ch_fresh');
  });

  it('a config change during verification aborts it and ignores a late PASS', async () => {
    harness = installFetchHarness({ honorAbort: false });
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_old', params: { maxValue: 3 }, expiresIn: 60 }),
    );
    await flushAsync();

    await w.find('[data-value="2"]').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[1].url).toBe('/v1/verify');
    expect((harness.calls[1].body as unknown as VerifyRequestBody).answer).toEqual({
      kind: 'number',
      value: 2,
    });
    expect(api(w).getState().status).toBe('verifying');

    await w.setProps({ scene: 'checkout' });
    await flushAsync();
    expect(harness.calls[1].signal?.aborted).toBe(true);
    expect(harness.calls).toHaveLength(3);
    expect((harness.calls[2].body as unknown as ChallengeRequestBody).scene).toBe('checkout');
    expect(api(w).getState()).toMatchObject({
      status: 'loading',
      ticket: null,
      challengeId: null,
    });

    harness.respond(1, { apiVersion: '1.0', result: 'PASS', ticket: 'tk_stale', expiresIn: 120 });
    await flushAsync();
    expect(w.emitted('verified')).toBeUndefined();
    expect(api(w).getState()).toMatchObject({ status: 'loading', ticket: null });
    expect(api(w).getTicket()).toBeNull();

    harness.respond(2, challengePayload('click', { challengeId: 'ch_new' }));
    await flushAsync();
    expect(api(w).getState()).toMatchObject({
      status: 'ready',
      challengeId: 'ch_new',
      ticket: null,
    });
    expect(w.emitted('verified')).toBeUndefined();
  });

  it('reset() during a pending load aborts it and only the newer response is applied', async () => {
    harness = installFetchHarness({ honorAbort: false });
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    const resetting = api(w).reset();
    await flushAsync();

    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[0].signal?.aborted).toBe(true);

    harness.respond(0, challengePayload('click', { challengeId: 'ch_stale' }));
    await flushAsync();
    expect(api(w).getState()).toMatchObject({ status: 'loading', challengeId: null });
    expect(w.emitted('loaded')).toBeUndefined();

    harness.respond(1, challengePayload('click', { challengeId: 'ch_reset' }));
    await resetting;
    await flushAsync();
    expect(api(w).getState()).toMatchObject({ status: 'ready', challengeId: 'ch_reset' });
    expect(w.emitted('loaded')).toHaveLength(1);
  });

  it('never starts a second overlapping verify while one is in flight', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_once', params: { maxValue: 4 } }),
    );
    await flushAsync();

    await w.find('[data-value="2"]').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    expect(api(w).getState().status).toBe('verifying');

    // Disabled buttons and keyboard presses must not emit another answer.
    await w.find('[data-value="3"]').trigger('click');
    fireKey(w.find('.k-number').element, 'Enter');
    await flushAsync();
    expect(harness.calls).toHaveLength(2);

    harness.respond(1, { apiVersion: '1.0', result: 'PASS', ticket: 'tk_once', expiresIn: 120 });
    await flushAsync();
    expect(w.emitted('verified')).toHaveLength(1);
    expect(harness.calls).toHaveLength(2);
  });

  it('unmount aborts an in-flight challenge and ignores its late response', async () => {
    harness = installFetchHarness({ honorAbort: false });
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    const first = harness.calls[0];
    w.unmount();
    cleanup = null;

    expect(first.signal?.aborted).toBe(true);
    harness.respond(0, challengePayload('click', { challengeId: 'ch_late' }));
    await flushAsync();
    expect(w.emitted('loaded')).toBeUndefined();
    expect(w.emitted('verified')).toBeUndefined();
    expect(w.emitted('failed')).toBeUndefined();
    expect(w.emitted('error')).toBeUndefined();
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
  });

  it('unmount clears the 180 ms click timer and countdown, so no late verify is sent', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_unmount', expiresIn: 40 }));
    await flushAsync();

    fireKey(w.find('.k-canvas--click').element, 'Enter');
    await flushAsync();
    expect(vi.getTimerCount()).toBe(2); // countdown interval + 180 ms submit delay
    w.unmount();
    cleanup = null;
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(1000);
    await flushAsync();
    expect(harness.calls).toHaveLength(1);
  });

  it('unmount cancels a pending auto-retry, so no late challenge request starts', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_retry_unmount', params: { maxValue: 2 } }),
    );
    await flushAsync();
    await w.find('[data-value="1"]').trigger('click');
    await flushAsync();
    harness.respond(1, apiErrorPayload('KESTREL_MISMATCH'), { ok: false, status: 400 });
    await flushAsync();
    expect(api(w).getState().status).toBe('error');
    expect(vi.getTimerCount()).toBe(1);

    w.unmount();
    cleanup = null;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
  });

  const timeoutCases: Array<{ name: string; props: KestrelCaptchaProps; timeout: number }> = [
    { name: '30000 ms default', props: {}, timeout: 30000 },
    {
      name: 'invalid value falling back to 30000 ms',
      props: { requestTimeoutMs: 10 },
      timeout: 30000,
    },
    { name: 'custom requestTimeoutMs', props: { requestTimeoutMs: 2500 }, timeout: 2500 },
  ];

  it.each(timeoutCases)(
    'passes requestTimeoutMs to the challenge request ($name)',
    async ({ props, timeout }) => {
      vi.useFakeTimers();
      harness = installFetchHarness();
      const w = mountCaptcha({ autoLoad: true, ...props });
      await flushAsync();
      expect(api(w).getState().status).toBe('loading');

      await vi.advanceTimersByTimeAsync(timeout - 1);
      await flushAsync();
      expect(api(w).getState().status).toBe('loading');
      expect(w.emitted('error')).toBeUndefined();

      await vi.advanceTimersByTimeAsync(1);
      await flushAsync();
      expect(harness.calls[0].signal?.aborted).toBe(true);
      expect(w.emitted('error')).toEqual([
        [{ code: 'KESTREL_TIMEOUT', message: expect.any(String) }],
      ]);
      expect(api(w).getState().status).toBe('error');
    },
  );

  it('changing requestTimeoutMs mid-flight aborts the old request and applies the new timeout', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, requestTimeoutMs: 5000 });
    await flushAsync();
    await vi.advanceTimersByTimeAsync(1000);
    await w.setProps({ requestTimeoutMs: 2000 });
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[0].signal?.aborted).toBe(true);

    await vi.advanceTimersByTimeAsync(1999);
    await flushAsync();
    expect(api(w).getState().status).toBe('loading');
    await vi.advanceTimersByTimeAsync(1);
    await flushAsync();
    expect(w.emitted('error')).toEqual([
      [{ code: 'KESTREL_TIMEOUT', message: expect.any(String) }],
    ]);
  });
});
