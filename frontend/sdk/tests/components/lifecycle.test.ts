// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, type VNode } from 'vue';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import { fireKey, flushAsync, installDomShims } from '../helpers/dom';
import { installFetchHarness, type FetchHarness } from '../helpers/fetch';
import {
  PIXEL_PNG,
  allowPayload,
  challengePayload,
  passPayload,
  type ChallengeRequestBody,
  type VerifyRequestBody,
} from '../helpers/fixtures';

installDomShims();

let cleanup: (() => void) | null = null;
let harness: FetchHarness | null = null;

function mountCaptcha(props: KestrelCaptchaProps = {}, brand?: () => VNode) {
  const mounted = mount(KestrelCaptcha, {
    props,
    slots: brand ? { brand } : undefined,
    attachTo: document.body,
  });
  cleanup = () => mounted.unmount();
  return mounted;
}

function api(current: ReturnType<typeof mountCaptcha>): KestrelCaptchaExpose {
  return current.vm as unknown as KestrelCaptchaExpose;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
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

describe('KestrelCaptcha lifecycle', () => {
  it('shows the built-in marks by default and hides them without reloading a challenge', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha();
    harness.respond(0, challengePayload('slide'));
    await flushAsync();

    expect(w.find('.k-head__wordmark').exists()).toBe(true);
    expect(w.find('.k-foot__brand').exists()).toBe(true);
    await w.setProps({ showBranding: false });

    expect(w.find('.k-mark').exists()).toBe(false);
    expect(w.find('.k-head__wordmark, .k-head__sep, .k-foot__brand').exists()).toBe(false);
    expect(w.find('.k-title').text()).toBe('安全验证');
    expect(w.find('.k-foot__hint').exists()).toBe(true);
    expect(w.find('[role="timer"]').exists()).toBe(true);
    expect(api(w).getState().status).toBe('ready');
    expect(harness.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses only the host brand in the header and lets showBranding hide it', async () => {
    const w = mountCaptcha({ autoLoad: false }, () => h('img', { src: '/brand.svg', alt: 'Acme' }));

    expect(w.find('.k-head img[alt="Acme"]').exists()).toBe(true);
    expect(w.find('.k-mark, .k-head__wordmark, .k-foot__brand, .k-idle__mark').exists()).toBe(
      false,
    );
    expect(w.find('.k-start').exists()).toBe(true);

    await w.setProps({ showBranding: false });
    expect(w.find('img[alt="Acme"]').exists()).toBe(false);
    expect(w.find('.k-head__sep').exists()).toBe(false);
    expect(w.find('.k-title').text()).toBe('安全验证');
  });

  it('autoLoad: shows the loading skeleton, then renders the authored challenge', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ apiBase: '/kestrel', autoLoad: true });
    await flushAsync();

    expect(harness.fetchMock).toHaveBeenCalledTimes(1);
    expect(harness.calls[0].url).toBe('/kestrel/v1/challenge');
    const request = harness.calls[0].body as unknown as ChallengeRequestBody;
    expect(request.apiVersion).toBe('1.0');
    expect(request.scene).toBe('login');
    expect(request.locale).toBe('zh-CN');
    expect(request.client.sdkVersion).toBe('2.0.1');

    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('loading');
    expect(w.find('.k-card').attributes('aria-busy')).toBe('true');
    expect(w.find('.k-loading__label').attributes('role')).toBe('status');
    expect(w.find('.k-loading__label').text()).toContain('正在准备验证');
    expect(w.find('.k-start').exists()).toBe(false);

    harness.respond(
      0,
      challengePayload('click', {
        challengeId: 'ch_authored',
        prompt: { key: 'pick.icon', text: '请点击指定的图标' },
        expiresIn: 45,
      }),
    );
    await flushAsync();

    expect(w.emitted('loaded')).toHaveLength(1);
    expect(w.emitted('loaded')![0][0]).toMatchObject({
      challengeId: 'ch_authored',
      type: 'ICON_PICK',
      interaction: 'click',
      prompt: { key: 'pick.icon', text: '请点击指定的图标' },
    });
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('ready');
    expect(w.find('.kestrel-captcha').attributes('data-kestrel-ready')).toBe('true');
    expect(w.find('.kestrel-captcha').attributes('data-interaction')).toBe('click');
    expect(w.find('.kestrel-captcha').attributes('data-challenge-type')).toBe('ICON_PICK');
    expect(w.find('.k-card').attributes('aria-busy')).toBeUndefined();
    expect(w.find('.k-loading').exists()).toBe(false);
    expect(w.find('.k-prompt').text()).toBe('请点击指定的图标');
    expect(w.find('.k-prompt').attributes('aria-live')).toBe('polite');
    expect(w.find('.k-canvas--click').exists()).toBe(true);
    expect(w.find('.k-canvas__bg').attributes('src')).toBe(PIXEL_PNG);

    expect(api(w).getState()).toMatchObject({
      status: 'ready',
      challengeId: 'ch_authored',
      type: 'ICON_PICK',
      interaction: 'click',
      prompt: { key: 'pick.icon', text: '请点击指定的图标' },
      ticket: null,
      expiresIn: 45,
      secondsRemaining: 45,
      error: null,
      answer: null,
    });
    const timer = w.find('[role="timer"]');
    expect(timer.exists()).toBe(true);
    expect(timer.attributes('aria-live')).toBe('off');
    expect(timer.attributes('aria-label')).toBe('剩余时间 45 秒');
    expect(timer.text()).toContain('45 秒');
  });

  it('autoLoad=false: stays idle until the start button is clicked, then loads', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: false, scene: 'signup' });
    await flushAsync();

    expect(harness.fetchMock).not.toHaveBeenCalled();
    expect(w.find('.k-idle').exists()).toBe(true);
    expect(w.find('.k-start').attributes('type')).toBe('button');
    expect(w.find('.k-start').text()).toBe('开始验证');
    expect(w.find('.kestrel-captcha').attributes('data-state')).toBe('idle');
    expect(w.find('.k-idle__hint').text().length).toBeGreaterThan(0);
    expect(w.find('.k-canvas').exists()).toBe(false);
    expect(w.emitted('loaded')).toBeUndefined();

    await w.find('.k-start').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(1);
    expect((harness.calls[0].body as unknown as ChallengeRequestBody).scene).toBe('signup');
    expect(w.find('.k-loading').exists()).toBe(true);

    harness.respond(0, challengePayload('number', { challengeId: 'ch_number' }));
    await flushAsync();
    expect(w.find('.k-number').exists()).toBe(true);
    expect(w.find('.kestrel-captcha').attributes('data-interaction')).toBe('number');
    expect(w.find('.kestrel-captcha').attributes('data-challenge-type')).toBe('SHAPE_COUNT');
    expect(w.emitted('loaded')).toHaveLength(1);
  });

  it('ALLOW: enters success without a challenge and returns the ticket from getTicket()', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, allowPayload({ ticket: 'tk_seamless', expiresIn: 90 }));
    await flushAsync();

    expect(w.emitted('loaded')).toBeUndefined();
    expect(w.emitted('verified')).toEqual([[{ ticket: 'tk_seamless', expiresIn: 90 }]]);
    expect(w.find('.k-success').exists()).toBe(true);
    expect(w.find('.k-success').attributes('role')).toBe('status');
    expect(w.find('.k-success').attributes('aria-live')).toBe('polite');
    expect(w.find('.k-success__hint').text()).toContain('无感');
    expect(w.find('.k-success__title').text()).toBe('验证通过');
    expect(w.find('[role="timer"]').exists()).toBe(false);
    expect(w.find('.k-canvas').exists()).toBe(false);
    expect(api(w).getTicket()).toBe('tk_seamless');
    expect(api(w).getState()).toMatchObject({
      status: 'success',
      challengeId: null,
      type: null,
      ticket: 'tk_seamless',
      expiresIn: 90,
      secondsRemaining: null,
      answer: null,
    });
  });

  it('verify PASS: keyboard selection submits telemetry, returns a ticket and never persists it', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const w = mountCaptcha({ autoLoad: true, apiBase: '/kestrel' });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_verify', expiresIn: 30 }));
    await flushAsync();

    const canvas = w.find('.k-canvas--click').element;
    fireKey(canvas, 'ArrowRight');
    await flushAsync();
    expect(w.find('.k-key-target').exists()).toBe(true);
    fireKey(canvas, 'Enter');
    await flushAsync();
    expect(w.find('.k-marker--click').exists()).toBe(true);
    expect(harness.calls).toHaveLength(1);
    expect(w.find('.k-canvas--click').attributes('aria-disabled')).toBe('true');

    await vi.advanceTimersByTimeAsync(180);
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    expect(harness.calls[1].url).toBe('/kestrel/v1/verify');
    const verify = harness.calls[1].body as unknown as VerifyRequestBody;
    expect(verify.apiVersion).toBe('1.0');
    expect(verify.challengeId).toBe('ch_verify');
    expect(verify.answer).toEqual({ kind: 'click', points: [{ x: 5200, y: 5000 }] });
    expect(verify.telemetry.schema).toBe('track.v1');
    expect(verify.telemetry.locale).toBe('zh-CN');
    expect(verify.telemetry.durationMs).toBeGreaterThan(0);
    expect(verify.telemetry.pointer).toEqual([]);
    expect(verify.telemetry.clicks).toHaveLength(1);
    expect(verify.telemetry.clicks[0]).toMatchObject({ x: 0.52, y: 0.5, n: 1 });
    expect(verify.telemetry.clicks[0].t).toBeGreaterThanOrEqual(0);
    expect('privacyMode' in verify.telemetry).toBe(false);

    expect(w.find('.k-overlay--busy').exists()).toBe(true);
    expect(w.find('.k-overlay--busy').attributes('role')).toBe('status');
    expect(w.find('.k-overlay--busy').attributes('aria-live')).toBe('polite');
    expect(w.find('.k-card').attributes('aria-busy')).toBe('true');

    harness.respond(1, passPayload({ ticket: 'tk_verified', expiresIn: 75 }));
    await flushAsync();

    expect(w.emitted('verified')).toEqual([
      [{ ticket: 'tk_verified', expiresIn: 75, challengeId: 'ch_verify', type: 'ICON_PICK' }],
    ]);
    expect(w.emitted('failed')).toBeUndefined();
    expect(api(w).getTicket()).toBe('tk_verified');
    expect(w.find('.k-success').exists()).toBe(true);
    expect(w.find('.k-success__hint').text()).toBe('已完成人机验证，可以继续操作。');
    expect(w.find('.k-card').attributes('aria-busy')).toBeUndefined();
    expect(api(w).getState()).toMatchObject({
      status: 'success',
      ticket: 'tk_verified',
      expiresIn: 75,
      secondsRemaining: null,
      answer: { kind: 'click', points: [{ x: 5200, y: 5000 }] },
      challengeId: 'ch_verify',
    });

    // No localStorage/sessionStorage writes anywhere in the flow.
    expect(setItemSpy).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    w.unmount();
    cleanup = null;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reset() and refresh() clear the ticket and load fresh challenges', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('number', { challengeId: 'ch_first', expiresIn: 30 }));
    await flushAsync();
    await w.find('[data-value="2"]').trigger('click');
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    harness.respond(1, passPayload({ ticket: 'tk_first' }));
    await flushAsync();
    expect(api(w).getTicket()).toBe('tk_first');

    const resetting = api(w).reset();
    await flushAsync();
    expect(api(w).getTicket()).toBeNull();
    expect(api(w).getState()).toMatchObject({
      status: 'loading',
      ticket: null,
      challengeId: null,
      answer: null,
      error: null,
    });
    expect(harness.calls).toHaveLength(3);
    harness.respond(2, challengePayload('click', { challengeId: 'ch_second', expiresIn: 20 }));
    await resetting;
    await flushAsync();
    expect(api(w).getState()).toMatchObject({
      status: 'ready',
      challengeId: 'ch_second',
      ticket: null,
    });
    expect(w.find('.k-canvas--click').exists()).toBe(true);

    const refreshing = api(w).refresh();
    await flushAsync();
    expect(harness.calls).toHaveLength(4);
    harness.respond(3, allowPayload({ ticket: 'tk_refreshed', expiresIn: 60 }));
    await refreshing;
    await flushAsync();
    expect(api(w).getTicket()).toBe('tk_refreshed');
    expect(w.emitted('verified')).toHaveLength(2);
    expect(w.find('.k-success__hint').text()).toContain('无感');
  });

  it('config change clears a PASS ticket, aborts stale work and reloads with the new scene', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('number', { challengeId: 'ch_before' }));
    await flushAsync();
    await w.find('[data-value="1"]').trigger('click');
    await flushAsync();
    harness.respond(1, passPayload({ ticket: 'tk_before' }));
    await flushAsync();
    expect(api(w).getTicket()).toBe('tk_before');

    await w.setProps({ scene: 'checkout' });
    await flushAsync();
    expect(api(w).getTicket()).toBeNull();
    expect(api(w).getState().status).toBe('loading');
    expect(harness.calls).toHaveLength(3);
    expect((harness.calls[2].body as unknown as ChallengeRequestBody).scene).toBe('checkout');
    harness.respond(2, challengePayload('click', { challengeId: 'ch_after' }));
    await flushAsync();
    expect(api(w).getState().challengeId).toBe('ch_after');
    expect(w.emitted('verified')).toHaveLength(1);
  });

  it('localizes copy, normalizes the locale and falls back to the default title for blank input', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, locale: 'en-GB', title: '  Host title  ' });
    await flushAsync();
    expect(w.find('.k-title').text()).toBe('Host title');
    expect(w.find('.kestrel-captcha').attributes('data-locale')).toBe('en-US');
    expect(w.find('.k-loading__label').text()).toContain('Preparing your challenge');
    const request = harness.calls[0].body as unknown as ChallengeRequestBody;
    expect(request.locale).toBe('en-US');
    expect(request.client.language).toBe('en-US');
    expect(request.client.signals.language).toBe('en-US');
    harness.respond(
      0,
      challengePayload('click', { challengeId: 'ch_en', prompt: { key: 'p', text: 'Pick one' } }),
    );
    await flushAsync();
    expect(w.find('.k-prompt').text()).toBe('Pick one');
    expect(w.find('.k-icon-btn[aria-label="Refresh challenge"]').exists()).toBe(true);
    expect(w.find('.k-foot__hint').text()).toBe('Click the matching spot in the image');

    w.unmount();
    cleanup = null;
    const fallback = mountCaptcha({ autoLoad: false, title: '   ' });
    expect(fallback.find('.k-title').text()).toBe('安全验证');
  });
});
