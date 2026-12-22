// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import { flushAsync, installDomShims } from '../helpers/dom';
import { installFetchHarness, type FetchHarness } from '../helpers/fetch';
import { challengePayload, passPayload } from '../helpers/fixtures';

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

describe('KestrelCaptcha accessibility semantics', () => {
  it('exposes region/status/live semantics and labelled keyboard targets on the inline card', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();

    const card = w.find('.k-card');
    expect(card.attributes('role')).toBe('region');
    expect(card.attributes('aria-modal')).toBeUndefined();
    expect(card.attributes('tabindex')).toBe('-1');
    expect(card.attributes('aria-busy')).toBe('true');
    expect(card.attributes('aria-labelledby')).toBe(w.find('.k-title').attributes('id'));
    expect(w.find('.k-loading__label').attributes('role')).toBe('status');

    harness.respond(
      0,
      challengePayload('click', {
        challengeId: 'ch_a11y',
        prompt: { key: 'pick.blue', text: 'Pick the blue shape' },
        expiresIn: 20,
      }),
    );
    await flushAsync();

    const canvas = w.find('.k-canvas--click');
    expect(canvas.attributes('role')).toBe('img');
    expect(canvas.attributes('aria-label')).toBe('Pick the blue shape');
    expect(canvas.attributes('tabindex')).toBe('0');
    expect(canvas.attributes('aria-disabled')).toBeUndefined();
    const hintId = canvas.attributes('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(w.find(`#${hintId}`).text()).toBe('使用方向键移动定位点，按回车键或空格键确认。');
    expect(w.find('.k-prompt').attributes('aria-live')).toBe('polite');
    expect(card.attributes('aria-busy')).toBeUndefined();

    const actions = w.findAll('.k-head__actions .k-icon-btn');
    expect(actions).toHaveLength(1);
    expect(actions[0].attributes('aria-label')).toBe('刷新验证');
    expect(actions[0].attributes('title')).toBe('刷新验证');
    for (const button of w.findAll('button')) {
      expect(button.attributes('type')).toBe('button');
    }
    const timer = w.find('[role="timer"]');
    expect(timer.attributes('aria-live')).toBe('off');
    expect(timer.attributes('aria-label')).toBe('剩余时间 20 秒');
    expect(timer.attributes('title')).toBe('剩余时间 20 秒');
    expect(w.find('.k-head__brand .k-mark').attributes('aria-hidden')).toBe('true');
  });

  it('announces verification politely, then the success status; locks controls with ARIA while busy', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_busy', params: { maxValue: 3 } }),
    );
    await flushAsync();

    await w.find('[data-value="2"]').trigger('click');
    await flushAsync();
    const busy = w.find('.k-overlay--busy');
    expect(busy.exists()).toBe(true);
    expect(busy.attributes('role')).toBe('status');
    expect(busy.attributes('aria-live')).toBe('polite');
    expect(busy.text().length).toBeGreaterThan(0);
    expect(w.find('.k-card').attributes('aria-busy')).toBe('true');
    expect(w.find('.k-number-pad').attributes('role')).toBe('group');
    expect(w.find('.k-number-pad').attributes('aria-label')).toBe('选择正确数字');
    for (const key of w.findAll('.k-number-key')) {
      expect(key.attributes('disabled')).toBeDefined();
      expect(key.attributes('aria-label')).toMatch(/^数字 \d$/);
    }

    harness.respond(1, passPayload({ ticket: 'tk_busy' }));
    await flushAsync();
    const success = w.find('.k-success');
    expect(success.attributes('role')).toBe('status');
    expect(success.attributes('aria-live')).toBe('polite');
    expect(w.find('.k-card').attributes('aria-busy')).toBeUndefined();
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(w.find('.k-success__title').text()).toBe('验证通过');
  });

  it('uses alert roles for errors and renders localized labels without raw transport messages', async () => {
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true, locale: 'en-US' });
    await flushAsync();
    harness.calls[0].reject(new TypeError('raw network detail should not surface'));
    await flushAsync();

    expect(w.find('.k-title').text()).toBe('Security check');
    const panel = w.find('.k-error-panel');
    expect(panel.attributes('role')).toBe('alert');
    expect(w.find('.k-error-title').text()).toBe('Verification not completed');
    expect(w.find('.k-retry').text()).toBe('Try again');
    expect(w.find('.k-retry').attributes('type')).toBe('button');
    expect(w.find('.k-error-message').text().length).toBeGreaterThan(0);
    expect(w.find('.k-error-message').text()).not.toContain('raw network detail');
    expect(api(w).getState().status).toBe('error');
  });

  it('turns the countdown amber at 10 s and red at 5 s while keeping localized labels in sync', async () => {
    vi.useFakeTimers();
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_timer', expiresIn: 12 }));
    await flushAsync();

    const timer = () => w.find('[role="timer"]');
    expect(timer().classes()).not.toContain('is-warning');
    expect(timer().classes()).not.toContain('is-danger');
    expect(timer().text()).toContain('12 秒');

    await vi.advanceTimersByTimeAsync(2000);
    await flushAsync();
    expect(api(w).getState().secondsRemaining).toBe(10);
    expect(timer().classes()).toContain('is-warning');
    expect(timer().classes()).not.toContain('is-danger');
    expect(timer().text()).toContain('10 秒');
    expect(timer().attributes('aria-label')).toBe('剩余时间 10 秒');
    expect(timer().attributes('title')).toBe('剩余时间 10 秒');

    await vi.advanceTimersByTimeAsync(5000);
    await flushAsync();
    expect(api(w).getState().secondsRemaining).toBe(5);
    expect(timer().classes()).toContain('is-warning');
    expect(timer().classes()).toContain('is-danger');
    expect(timer().text()).toContain('5 秒');
    expect(timer().attributes('aria-label')).toBe('剩余时间 5 秒');
  });
});
