/**
 * Modal focus and scroll-lock helper.
 *
 * `activate()` remembers the currently focused element and locks body scroll;
 * `deactivate()` releases the lock and restores focus to that element on the
 * next tick (after the dialog has left the DOM). `trapTab()` keeps Tab and
 * Shift+Tab inside the card, wrapping at both ends. Scroll locking is
 * idempotent and always restores the exact previous inline overflow value.
 */
import { nextTick, type Ref } from 'vue';

/** Same selector the card has always used for its trap; only rendered controls participate. */
const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface UseModalFocusOptions {
  /** Card element that receives initial focus and bounds the trap. */
  cardEl: Ref<HTMLElement | null>;
}

export interface ModalFocusController {
  /** Remember the opener and lock body scroll (call after the modal becomes visible). */
  activate: () => void;
  /** Unlock scroll and (by default) restore focus to the remembered opener on the next tick. */
  deactivate: (options?: { restoreFocus?: boolean }) => void;
  /** Trap Tab inside the card. Returns true when the event was handled. */
  trapTab: (event: KeyboardEvent) => boolean;
  /** Focus the card itself with `preventScroll`. */
  focusCard: () => void;
  lockScroll: () => void;
  unlockScroll: () => void;
  isScrollLocked: () => boolean;
}

export function useModalFocus(options: UseModalFocusOptions): ModalFocusController {
  const { cardEl } = options;

  let previouslyFocused: HTMLElement | null = null;
  let previousBodyOverflow: string | null = null;
  let scrollLocked = false;

  /** Lock body scroll, remembering the previous overflow value (idempotent). */
  function lockScroll(): void {
    if (typeof document === 'undefined' || scrollLocked) return;
    previousBodyOverflow = document.body.style.overflow;
    scrollLocked = true;
    document.body.style.overflow = 'hidden';
  }

  function unlockScroll(): void {
    if (typeof document === 'undefined' || !scrollLocked) return;
    document.body.style.overflow = previousBodyOverflow ?? '';
    previousBodyOverflow = null;
    scrollLocked = false;
  }

  function activate(): void {
    if (typeof document !== 'undefined') {
      previouslyFocused =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    lockScroll();
  }

  function focusCard(): void {
    cardEl.value?.focus({ preventScroll: true });
  }

  function scheduleFocusRestore(): void {
    const target = previouslyFocused;
    previouslyFocused = null;
    void nextTick(() => {
      if (target && target.isConnected) target.focus({ preventScroll: true });
    });
  }

  function deactivate(opts: { restoreFocus?: boolean } = {}): void {
    unlockScroll();
    if (opts.restoreFocus === false) previouslyFocused = null;
    else scheduleFocusRestore();
  }

  function trapTab(event: KeyboardEvent): boolean {
    const card = cardEl.value;
    if (!card) return false;
    // Keep the active element even when layout reports a null offsetParent.
    const focusable = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (element) => element.offsetParent !== null || element === document.activeElement,
    );
    if (focusable.length === 0) {
      event.preventDefault();
      card.focus({ preventScroll: true });
      return true;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === card)) {
      event.preventDefault();
      last.focus({ preventScroll: true });
      return true;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  return {
    activate,
    deactivate,
    trapTab,
    focusCard,
    lockScroll,
    unlockScroll,
    isScrollLocked: () => scrollLocked,
  };
}
