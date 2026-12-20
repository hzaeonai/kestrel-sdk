// @vitest-environment jsdom
import { ref } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { useModalFocus } from '../src/composables/useModalFocus';
import { fireKey, flushAsync, installDomShims } from './helpers/dom';

installDomShims();

afterEach(() => {
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

function button(label: string): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  return element;
}

describe('useModalFocus', () => {
  it('locks scroll idempotently, restores the exact prior overflow and focuses the opener', async () => {
    document.body.style.overflow = 'auto';
    const opener = button('opener');
    document.body.appendChild(opener);
    opener.focus();

    const card = document.createElement('div');
    card.tabIndex = -1;
    document.body.appendChild(card);
    const first = button('first');
    const second = button('second');
    card.append(first, second);
    const cardEl = ref<HTMLElement | null>(card);
    const controller = useModalFocus({ cardEl });
    card.addEventListener('keydown', (event) => {
      controller.trapTab(event);
    });

    expect(controller.isScrollLocked()).toBe(false);
    controller.activate();
    controller.activate();
    expect(document.body.style.overflow).toBe('hidden');
    expect(controller.isScrollLocked()).toBe(true);

    controller.focusCard();
    expect(document.activeElement).toBe(card);

    const fromCard = fireKey(card, 'Tab', { shiftKey: true });
    expect(fromCard.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(second);

    const wrapsForward = fireKey(second, 'Tab');
    expect(wrapsForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const middle = fireKey(first, 'Tab');
    expect(middle.defaultPrevented).toBe(false);

    controller.deactivate();
    expect(document.body.style.overflow).toBe('auto');
    expect(controller.isScrollLocked()).toBe(false);
    await flushAsync();
    expect(document.activeElement).toBe(opener);
  });

  it('restores a pre-existing hidden overflow, falls back to the card when empty and can skip focus restore', async () => {
    document.body.style.overflow = 'clip';
    const opener = button('opener');
    document.body.appendChild(opener);
    opener.focus();

    const emptyCard = document.createElement('div');
    emptyCard.tabIndex = -1;
    document.body.appendChild(emptyCard);
    const cardEl = ref<HTMLElement | null>(emptyCard);
    const controller = useModalFocus({ cardEl });
    emptyCard.addEventListener('keydown', (event) => {
      controller.trapTab(event);
    });

    controller.activate();
    expect(document.body.style.overflow).toBe('hidden');
    const tab = fireKey(emptyCard, 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(emptyCard);

    controller.deactivate({ restoreFocus: false });
    expect(document.body.style.overflow).toBe('clip');
    expect(controller.isScrollLocked()).toBe(false);
    opener.focus();
    await flushAsync();
    expect(document.activeElement).toBe(opener);

    // A second deactivate without an active lock is a no-op.
    controller.deactivate();
    expect(document.body.style.overflow).toBe('clip');
  });

  it('unlocks even when the card is missing and re-activation after deactivate remembers the new opener', async () => {
    document.body.style.overflow = 'scroll';
    const opener = button('opener');
    const other = button('other');
    document.body.append(opener, other);
    const cardEl = ref<HTMLElement | null>(null);
    const controller = useModalFocus({ cardEl });

    opener.focus();
    controller.activate();
    expect(document.body.style.overflow).toBe('hidden');
    controller.focusCard();
    expect(document.activeElement).toBe(opener);
    controller.deactivate();
    await flushAsync();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe('scroll');

    other.focus();
    controller.activate();
    controller.deactivate();
    await flushAsync();
    expect(document.activeElement).toBe(other);
    expect(document.body.style.overflow).toBe('scroll');
  });
});
