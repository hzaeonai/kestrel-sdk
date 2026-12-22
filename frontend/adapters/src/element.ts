import { createApp, h, shallowRef, type App } from 'vue';
import Captcha from '../../sdk/src/components/KestrelCaptcha.vue';
import '../../sdk/src/styles.css';
import type {
  CaptchaErrorEvent,
  FailedEvent,
  KestrelCaptchaExpose,
  KestrelCaptchaProps,
  KestrelCaptchaState,
  LoadedEvent,
  VerifiedEvent,
} from '../../sdk/src/types';

export type {
  CaptchaErrorEvent,
  FailedEvent,
  KestrelCaptchaProps,
  KestrelCaptchaState,
  LoadedEvent,
  VerifiedEvent,
} from '../../sdk/src/types';

export const KESTREL_TAG = 'kestrel-captcha';

export interface KestrelElementEvents {
  'kestrel-verified': VerifiedEvent;
  'kestrel-failed': FailedEvent;
  'kestrel-error': CaptchaErrorEvent;
  'kestrel-loaded': LoadedEvent;
  'kestrel-closed': undefined;
}

export interface KestrelElement extends HTMLElement {
  options: KestrelCaptchaProps;
  refresh(): Promise<void>;
  reset(): Promise<void>;
  open(): void;
  close(): void;
  getState(): KestrelCaptchaState | null;
  getTicket(): string | null;
  addEventListener<K extends keyof KestrelElementEvents>(
    type: K,
    listener: (event: CustomEvent<KestrelElementEvents[K]>) => void,
    options?: AddEventListenerOptions | boolean,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: AddEventListenerOptions | boolean,
  ): void;
}

declare global {
  interface HTMLElementTagNameMap {
    'kestrel-captcha': KestrelElement;
  }
}

const attributes = {
  'api-base': 'apiBase',
  scene: 'scene',
  locale: 'locale',
  mode: 'mode',
  appearance: 'appearance',
  theme: 'theme',
} as const;

/** Safe to import during SSR. Register in the browser before use. */
export function defineKestrelElement(): CustomElementConstructor | undefined {
  if (typeof customElements === 'undefined') return;
  const existing = customElements.get(KESTREL_TAG);
  if (existing) return existing;

  class KestrelCaptchaElement extends HTMLElement {
    static observedAttributes = Object.keys(attributes);
    #options: KestrelCaptchaProps = {};
    #props = shallowRef<KestrelCaptchaProps>({});
    #app: App | undefined;
    #captcha: KestrelCaptchaExpose | null = null;

    get options(): KestrelCaptchaProps {
      return { ...this.#options };
    }

    set options(value: KestrelCaptchaProps) {
      this.#options = { ...value };
      this.#syncOptions();
    }

    connectedCallback(): void {
      // Support assigning options before an unregistered element is upgraded.
      if (Object.prototype.hasOwnProperty.call(this, 'options')) {
        const options = this.options;
        Reflect.deleteProperty(this, 'options');
        this.options = options;
      }

      queueMicrotask(() => {
        if (!this.isConnected || this.#app) return;
        this.#syncOptions();
        this.#app = createApp({
          render: () =>
            h(Captcha, {
              ...this.#props.value,
              ref: (captcha: unknown) => { this.#captcha = captcha as KestrelCaptchaExpose | null; },
              onVerified: (value: VerifiedEvent) => this.#emit('kestrel-verified', value),
              onFailed: (value: FailedEvent) => this.#emit('kestrel-failed', value),
              onError: (value: CaptchaErrorEvent) => this.#emit('kestrel-error', value),
              onLoaded: (value: LoadedEvent) => this.#emit('kestrel-loaded', value),
              onClosed: () => this.#emit('kestrel-closed', undefined),
            }),
        });
        this.#app.mount(this);
      });
    }

    disconnectedCallback(): void {
      this.#app?.unmount();
      this.#app = undefined;
      this.#captcha = null;
      this.removeAttribute('data-v-app');
    }

    attributeChangedCallback(): void {
      this.#syncOptions();
    }

    refresh(): Promise<void> {
      return this.#captcha?.refresh() ?? Promise.resolve();
    }

    reset(): Promise<void> {
      return this.#captcha?.reset() ?? Promise.resolve();
    }

    open(): void {
      this.#captcha?.open();
    }

    close(): void {
      this.#captcha?.close();
    }

    getState(): KestrelCaptchaState | null {
      return this.#captcha?.getState() ?? null;
    }

    getTicket(): string | null {
      return this.#captcha?.getTicket() ?? null;
    }

    #syncOptions(): void {
      const props = Object.fromEntries(
        Object.entries(attributes)
          .filter(([attribute]) => this.hasAttribute(attribute))
          .map(([attribute, key]) => [key, this.getAttribute(attribute)]),
      ) as KestrelCaptchaProps;
      this.#props.value = { ...props, ...this.#options };
    }

    #emit<K extends keyof KestrelElementEvents>(type: K, detail: KestrelElementEvents[K]): void {
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }
  }

  customElements.define(KESTREL_TAG, KestrelCaptchaElement);
  return KestrelCaptchaElement;
}
