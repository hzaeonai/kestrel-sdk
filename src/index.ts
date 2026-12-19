/**
 * `@kestrel/vue3` entry: the component (named + default) plus flat re-exports
 * of every public type and pure helper. `vue` is the only peer dependency;
 * the ESM and UMD builds externalise it and add no runtime dependencies.
 */
import KestrelCaptcha from './components/KestrelCaptcha.vue';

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
