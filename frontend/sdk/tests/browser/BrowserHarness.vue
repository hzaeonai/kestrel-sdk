<script setup>
/**
 * Real-browser test harness: mounts the public `KestrelCaptcha` component from
 * `src/index.ts` (not the built bundle) and exposes its events and imperative
 * API on `window.__KESTREL_TEST__` for the Playwright smoke script.
 *
 * The scenario configuration is injected by Playwright with `addInitScript`
 * as `window.__KESTREL_TEST_CONFIG__` before this module runs.
 */
import { onMounted, ref } from 'vue';
import { KestrelCaptcha } from '../../src/index.ts';

const config = window.__KESTREL_TEST_CONFIG__ ?? {};
const captcha = ref(null);
const events = [];

function record(type, payload) {
  events.push(payload === undefined ? { type, at: Date.now() } : { type, at: Date.now(), payload });
}

onMounted(() => {
  window.__KESTREL_TEST__ = {
    config,
    events,
    getState: () => captcha.value?.getState() ?? null,
    getTicket: () => captcha.value?.getTicket() ?? null,
    open: () => captcha.value?.open(),
    close: () => captcha.value?.close(),
    refresh: () => captcha.value?.refresh(),
  };
});
</script>

<template>
  <main class="harness">
    <header class="harness__bar">
      <p class="harness__eyebrow">Kestrel SDK · browser harness</p>
      <h1 class="harness__title">Real-browser verification fixture</h1>
      <p class="harness__lede">
        Vue 3 mounts the public <code>KestrelCaptcha</code> component. Playwright mocks every
        <code>/kestrel/v1/*</code> request, records component events, and audits accessibility.
      </p>
      <button
        v-if="config.mode === 'modal'"
        type="button"
        class="harness__trigger"
        data-testid="open-trigger"
        @click="captcha?.open()"
      >
        Open verification
      </button>
    </header>

    <KestrelCaptcha
      ref="captcha"
      :api-base="config.apiBase ?? '/kestrel'"
      :scene="config.scene ?? 'browser-e2e'"
      :site-key="config.siteKey"
      :theme="config.theme"
      :locale="config.locale ?? 'en-US'"
      :title="config.title ?? 'Kestrel verification'"
      :mode="config.mode ?? 'inline'"
      :appearance="config.appearance ?? 'light'"
      :preferred-type="config.preferredType"
      :preferred-recipe="config.preferredRecipe"
      :telemetry-level="config.telemetryLevel ?? 'full'"
      :request-timeout-ms="config.requestTimeoutMs ?? 30000"
      :auto-load="config.autoLoad ?? true"
      :headers="config.headers"
      @verified="record('verified', $event)"
      @failed="record('failed', $event)"
      @error="record('error', $event)"
      @loaded="record('loaded', $event)"
      @closed="record('closed')"
    />

    <div v-if="config.tallPage" class="harness__tall" aria-hidden="true"></div>
  </main>
</template>

<style>
html {
  color-scheme: light;
  background: #eef2f7;
}

body {
  min-height: 100vh;
  margin: 0;
  color: #101828;
  background: #eef2f7;
  font-family:
    'Segoe UI',
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    sans-serif;
}

.harness {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 28px 16px 40px;
  overflow-wrap: anywhere;
}

.harness__bar {
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
}

.harness__eyebrow {
  margin: 0 0 6px;
  color: #475467;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.harness__title {
  margin: 0 0 8px;
  color: #101828;
  font-size: 24px;
  line-height: 1.2;
}

.harness__lede {
  margin: 0;
  color: #344054;
  font-size: 14px;
  line-height: 1.55;
}

.harness__lede code {
  padding: 1px 5px;
  color: #1d4ed8;
  background: #e8f0ff;
  border-radius: 4px;
  font-size: 12.5px;
}

.harness__trigger {
  min-height: 44px;
  margin-top: 14px;
  padding: 0 18px;
  color: #ffffff;
  font: inherit;
  font-weight: 600;
  background: #2563eb;
  border: 0;
  border-radius: 10px;
  cursor: pointer;
}

.harness__trigger:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.harness__tall {
  flex: 0 0 auto;
  width: 100%;
  height: 160vh;
}
</style>
