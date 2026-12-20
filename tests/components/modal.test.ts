// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import KestrelCaptcha from '../../src/components/KestrelCaptcha.vue';
import type { KestrelCaptchaExpose, KestrelCaptchaProps } from '../../src/types';
import { fireKey, flushAsync, focusableWithin, installDomShims } from '../helpers/dom';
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

function makeOpener(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Open verification';
  document.body.appendChild(button);
  return button;
}

function queryRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>('.kestrel-captcha');
  if (!root) throw new Error('KestrelCaptcha modal is not in the DOM');
  return root;
}

function queryDialog(root = queryRoot()): HTMLElement {
  const dialog = root.querySelector<HTMLElement>('.k-card');
  if (!dialog) throw new Error('KestrelCaptcha dialog is missing');
  return dialog;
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

describe('KestrelCaptcha modal mode', () => {
  it('open(): teleports a labelled dialog, focuses it, locks scroll and loads; close restores both', async () => {
    document.body.style.overflow = 'scroll';
    const opener = makeOpener();
    opener.focus();
    harness = installFetchHarness();
    const w = mountCaptcha({ mode: 'modal', autoLoad: false });

    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.body.style.overflow).toBe('scroll');
    expect(harness.calls).toHaveLength(0);

    api(w).open();
    await flushAsync();

    const root = queryRoot();
    const dialog = queryDialog(root);
    expect(root.classList.contains('kestrel-captcha--modal')).toBe(true);
    expect(root.getAttribute('data-mode')).toBe('modal');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('tabindex')).toBe('-1');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(root.querySelector(`#${labelledBy}`)?.textContent).toBe('安全验证');
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(dialog);
    expect(document.body.style.overflow).toBe('hidden');
    expect(harness.calls).toHaveLength(1);
    expect(root.querySelector('.k-close')?.getAttribute('aria-label')).toBe('关闭');

    harness.respond(0, challengePayload('click', { challengeId: 'ch_modal', expiresIn: 30 }));
    await flushAsync();
    expect(root.getAttribute('data-state')).toBe('ready');
    expect(dialog.getAttribute('aria-busy')).toBeNull();

    // Opening twice is idempotent: no reload and the scroll lock stays owned.
    api(w).open();
    await flushAsync();
    expect(harness.calls).toHaveLength(1);
    expect(document.body.style.overflow).toBe('hidden');

    (root.querySelector('.k-close') as HTMLElement).click();
    await flushAsync();
    expect(w.emitted('closed')).toHaveLength(1);
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.body.style.overflow).toBe('scroll');
    expect(document.activeElement).toBe(opener);
  });

  it('Escape closes except while verifying; backdrop click closes; focus and scroll are restored', async () => {
    document.body.style.overflow = 'auto';
    const opener = makeOpener();
    opener.focus();
    harness = installFetchHarness();
    const w = mountCaptcha({ mode: 'modal', autoLoad: false });
    api(w).open();
    await flushAsync();
    harness.respond(
      0,
      challengePayload('number', { challengeId: 'ch_modal_verify', params: { maxValue: 3 } }),
    );
    await flushAsync();

    let root = queryRoot();
    const dialog = queryDialog(root);
    await root.querySelector<HTMLElement>('[data-value="2"]')!.click();
    await flushAsync();
    expect(api(w).getState().status).toBe('verifying');
    expect(document.body.style.overflow).toBe('hidden');

    const escapeWhileVerifying = fireKey(dialog, 'Escape');
    expect(escapeWhileVerifying.defaultPrevented).toBe(false);
    root.click();
    (root.querySelector('.k-close') as HTMLButtonElement).click();
    await flushAsync();
    expect(w.emitted('closed')).toBeUndefined();
    expect(root.isConnected).toBe(true);
    expect(queryDialog(root).getAttribute('aria-busy')).toBe('true');
    expect(root.querySelector('.k-close')?.hasAttribute('disabled')).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    harness.respond(1, passPayload({ ticket: 'tk_modal' }));
    await flushAsync();
    expect(api(w).getState().status).toBe('success');

    const escape = fireKey(queryDialog(root), 'Escape');
    expect(escape.defaultPrevented).toBe(true);
    await flushAsync();
    expect(w.emitted('closed')).toHaveLength(1);
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
    expect(document.activeElement).toBe(opener);

    // Re-open keeps the finished challenge (no extra load) and backdrop click closes it.
    api(w).open();
    await flushAsync();
    expect(harness.calls).toHaveLength(2);
    root = queryRoot();
    root.click();
    await flushAsync();
    expect(w.emitted('closed')).toHaveLength(2);
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe('auto');
  });

  it('traps Tab / Shift+Tab inside the dialog without hijacking keys from the middle', async () => {
    const opener = makeOpener();
    opener.focus();
    harness = installFetchHarness();
    const w = mountCaptcha({ mode: 'modal', autoLoad: false });
    api(w).open();
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_trap', expiresIn: 30 }));
    await flushAsync();
    const dialog = queryDialog();
    const focusables = focusableWithin(dialog);
    expect(focusables.length).toBeGreaterThanOrEqual(3);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    const forward = fireKey(last, 'Tab');
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    first.focus();
    const backward = fireKey(first, 'Tab', { shiftKey: true });
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    dialog.focus();
    const backwardFromCard = fireKey(dialog, 'Tab', { shiftKey: true });
    expect(backwardFromCard.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    const middle = focusables[1];
    middle.focus();
    const middleTab = fireKey(middle, 'Tab');
    expect(middleTab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(middle);
  });

  it('inline cards never lock scroll, are regions rather than dialogs and ignore open()/close()', async () => {
    document.body.style.overflow = 'auto';
    harness = installFetchHarness();
    const w = mountCaptcha({ autoLoad: false, mode: 'inline' });
    expect(w.find('.k-card').attributes('role')).toBe('region');
    expect(w.find('.k-card').attributes('aria-modal')).toBeUndefined();
    expect(document.body.style.overflow).toBe('auto');

    api(w).open();
    api(w).close();
    await flushAsync();
    expect(document.body.style.overflow).toBe('auto');
    expect(harness.calls).toHaveLength(0);
    expect(w.emitted('closed')).toBeUndefined();
    expect(w.find('.k-card').attributes('role')).toBe('region');
    expect(w.find('.k-card').attributes('aria-modal')).toBeUndefined();
  });

  it('unmount releases the modal scroll lock and removes the teleported dialog', async () => {
    document.body.style.overflow = 'auto';
    harness = installFetchHarness();
    const w = mountCaptcha({ mode: 'modal', autoLoad: true });
    await flushAsync();
    harness.respond(0, challengePayload('click', { challengeId: 'ch_unmount_modal' }));
    await flushAsync();
    // autoLoad loaded a hidden challenge while closed; opening shows it without a reload.
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
    api(w).open();
    await flushAsync();
    expect(harness.calls).toHaveLength(1);
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.querySelector('.kestrel-captcha')).not.toBeNull();

    w.unmount();
    cleanup = null;
    expect(document.querySelector('.kestrel-captcha')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('switching to inline closes the open dialog, unlocks scroll and keeps loading inline', async () => {
    document.body.style.overflow = 'auto';
    const opener = makeOpener();
    opener.focus();
    harness = installFetchHarness();
    const w = mountCaptcha({ mode: 'modal', autoLoad: false });
    api(w).open();
    await flushAsync();
    expect(document.body.style.overflow).toBe('hidden');
    expect(harness.calls).toHaveLength(1);

    await w.setProps({ mode: 'inline' });
    await flushAsync();
    expect(document.body.style.overflow).toBe('auto');
    expect(document.activeElement).toBe(opener);
    expect(w.find('.k-card').attributes('role')).toBe('region');
    expect(w.find('.k-card').attributes('aria-modal')).toBeUndefined();
    expect(w.find('.k-loading').exists()).toBe(true);
    expect(w.emitted('closed')).toBeUndefined();

    harness.respond(0, challengePayload('click', { challengeId: 'ch_inline' }));
    await flushAsync();
    expect(w.find('.k-canvas--click').exists()).toBe(true);
  });
});
