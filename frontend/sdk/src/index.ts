/**
 * `@hzaeonai/kestrel-vue3` entry: the component (named + default) plus flat re-exports
 * of every public type and pure helper. `vue` is the only peer dependency;
 * the ESM and UMD builds externalise it and add no runtime dependencies.
 */
import type { ComponentOptionsMixin, DefineComponent } from 'vue';
import Captcha from './components/KestrelCaptcha.vue';
import type {
  CaptchaErrorEvent,
  FailedEvent,
  KestrelCaptchaExpose,
  KestrelCaptchaProps,
  LoadedEvent,
  VerifiedEvent,
} from './types';

type Empty = Record<never, never>;
type CaptchaEmits = {
  error: (payload: CaptchaErrorEvent) => void;
  verified: (payload: VerifiedEvent) => void;
  failed: (payload: FailedEvent) => void;
  loaded: (payload: LoadedEvent) => void;
  closed: () => void;
};
type CaptchaComponent = DefineComponent<
  KestrelCaptchaProps,
  KestrelCaptchaExpose,
  Empty,
  Empty,
  Empty,
  ComponentOptionsMixin,
  ComponentOptionsMixin,
  CaptchaEmits
> & {
  new (): { $slots: { brand?: () => unknown } };
};

// Keep the published type compatible with the minimum Vue peer. vue-tsc's
// inferred SFC type includes DefineComponent parameters added in Vue 3.5.
const KestrelCaptcha = Captcha as unknown as CaptchaComponent;

// Named export for `app.component(...)`/named imports; default for `import KestrelCaptcha`.
export { KestrelCaptcha };
export default KestrelCaptcha;

// Flat re-exports let hosts import helpers without touching internal paths.
export * from './types';
export * from './utils';
export * from './telemetry';
export * from './client';
export * from './errors';
export * from './protocol';
export * from './i18n';
