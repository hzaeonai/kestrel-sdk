/**
 * Browser-side test helpers for the jsdom test files.
 * Imported only from files carrying the `@vitest-environment jsdom` pragma.
 */
import { nextTick } from 'vue';

let installed = false;

/** jsdom has no layout engine: make visible controls report an offsetParent for the focus trap. */
export function installDomShims(): void {
  if (installed) return;
  installed = true;
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get() {
      return this.isConnected ? document.body : null;
    },
  });
}

/** Flush chained promise continuations and Vue's scheduler without relying on timers. */
export async function flushAsync(rounds = 6): Promise<void> {
  for (let index = 0; index < rounds; index += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

export interface RectInput {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
}

/** Give an element a deterministic layout box (jsdom otherwise returns all zeros). */
export function setRect(element: Element, rect: RectInput): void {
  const left = rect.left ?? 0;
  const top = rect.top ?? 0;
  const width = rect.width ?? 0;
  const height = rect.height ?? 0;
  Object.defineProperty(element, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }),
  });
}

export interface PointerInit {
  clientX?: number;
  clientY?: number;
  button?: number;
  isPrimary?: boolean;
  pointerId?: number;
}

/** Dispatch a pointer event shaped enough for the interaction handlers in jsdom. */
export function firePointer(
  element: Element,
  type: 'pointerdown' | 'pointermove',
  init: PointerInit = {},
): MouseEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(event, 'isPrimary', { value: init.isPrimary ?? true });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  element.dispatchEvent(event);
  return event;
}

export interface ClickInit {
  clientX?: number;
  clientY?: number;
  detail?: number;
}

/** Dispatch a MouseEvent click; `detail: 0` models keyboard/screen-reader activation. */
export function fireClick(element: Element, init: ClickInit = {}): MouseEvent {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    detail: init.detail ?? 1,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  element.dispatchEvent(event);
  return event;
}

export interface KeyInit {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

export function fireKey(element: Element, key: string, init: KeyInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    shiftKey: init.shiftKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    metaKey: init.metaKey ?? false,
  });
  element.dispatchEvent(event);
  return event;
}

/** Focusable elements in DOM order using the same selector as the trap. */
export function focusableWithin(root: Element): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}
