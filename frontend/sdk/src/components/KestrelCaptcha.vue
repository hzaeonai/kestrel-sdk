<script setup lang="ts">
/**
 * KestrelCaptcha — root card and public component API.
 *
 * The component is intentionally thin: this file owns props/emits, localized
 * copy and derived UI labels, while the challenge session state machine lives
 * in `useCaptchaSession` (request epochs/AbortControllers, countdown, delayed
 * auto-retry, failure routing, modal visibility/focus/scroll lock) and the
 * shared interaction helpers live under `src/composables/`.
 *
 * `telemetryLevel` supports `full`, `minimal` and `off`; in `off` mode the
 * parent drops every interaction/pointer/click signal before buffering, never
 * starts the interaction clock, and sends the protocol-valid empty telemetry
 * envelope (`privacyMode: 'off'`, `durationMs: 0`, empty arrays,
 * `signals: {}`). `requestTimeoutMs` (default 30000, valid 1000..120000) is
 * passed to both challenge and verify requests; invalid runtime values fall
 * back to the default.
 *
 * QA/host hooks: root `.kestrel-captcha` exposes `data-state`,
 * `data-kestrel-ready` ("true" only while ready), `data-locale`, `data-mode`,
 * `data-interaction`, `data-challenge-type`, `data-appearance`; `.k-card`
 * repeats `data-state` / `data-kestrel-ready` / `data-locale`.
 */
import { computed, onBeforeUnmount, onMounted, watch } from 'vue';
import BrandMark from './BrandMark.vue';
import ClickInteraction from './ClickInteraction.vue';
import NumberPadInteraction from './NumberPadInteraction.vue';
import PairClickInteraction from './PairClickInteraction.vue';
import RotateInteraction from './RotateInteraction.vue';
import SequenceClickInteraction from './SequenceClickInteraction.vue';
import SlideInteraction from './SlideInteraction.vue';
import { normalizeRequestTimeoutMs } from '../client';
import { useCaptchaSession } from '../composables/useCaptchaSession';
import { formatCopy, getCopy, normalizeLocale } from '../i18n';
import { normalizeTelemetryLevel } from '../telemetry';
import {
  type CaptchaErrorEvent,
  type FailedEvent,
  type KestrelCaptchaExpose,
  type KestrelCaptchaProps,
  type LoadedEvent,
  type VerifiedEvent,
} from '../types';

// Defaults mirror the public API; `locale` stays free-form and is normalized below.
const props = withDefaults(defineProps<KestrelCaptchaProps>(), {
  apiBase: '',
  scene: 'login',
  locale: 'zh-CN',
  mode: 'inline',
  appearance: 'light',
  showBranding: true,
  telemetryLevel: 'full',
  requestTimeoutMs: 30000,
  autoLoad: true,
});

defineSlots<{
  /** Replaces the built-in marks with host content in the card header. */
  brand?: () => unknown;
}>();

// `verified` = ALLOW/PASS; `error` = transport; `failed` = rejection/TTL; `loaded`/`closed` = lifecycle.
const emit = defineEmits<{
  (event: 'verified', payload: VerifiedEvent): void;
  (event: 'failed', payload: FailedEvent): void;
  (event: 'error', payload: CaptchaErrorEvent): void;
  (event: 'loaded', payload: LoadedEvent): void;
  (event: 'closed'): void;
}>();

// Per-instance ids keep `aria-labelledby` unique across multiple cards.
const instanceId = Math.random().toString(36).slice(2, 8);
const titleId = `kst-title-${instanceId}`;
// Normalize once: copy, children, request body and telemetry all share it.
const activeLocale = computed(() => normalizeLocale(props.locale));
const copy = computed(() => getCopy(activeLocale.value));
// A blank/whitespace host title falls back to the localized default.
const resolvedTitle = computed(() => props.title?.trim() || copy.value.title);
// Modal cards are teleported and only exist in the DOM while open.
const isModal = computed(() => props.mode === 'modal');
// Normalized telemetry profile: exact `off` is never downgraded to full/minimal.
const effectiveTelemetryLevel = computed(() => normalizeTelemetryLevel(props.telemetryLevel));
// Invalid/out-of-range runtime prop values fall back to 30000 ms per request.
const effectiveRequestTimeoutMs = computed(() => normalizeRequestTimeoutMs(props.requestTimeoutMs));

const session = useCaptchaSession({
  props,
  locale: activeLocale,
  telemetryLevel: effectiveTelemetryLevel,
  requestTimeoutMs: effectiveRequestTimeoutMs,
  emit: {
    verified: (event: VerifiedEvent) => emit('verified', event),
    failed: (event: FailedEvent) => emit('failed', event),
    error: (event: CaptchaErrorEvent) => emit('error', event),
    loaded: (event: LoadedEvent) => emit('loaded', event),
    closed: () => emit('closed'),
  },
});

const {
  status,
  challenge,
  errorState,
  autoRetryPending,
  secondsRemaining,
  cardEl,
  visible,
  interactionKey,
  isLocked,
  showRefresh,
  showErrorOverlay,
  loadChallenge,
  handleRetry,
  refresh,
  reset,
  open,
  close,
  onBackdropClick,
  onRootKeydown,
  onInteractionSubmit,
  handleInteract,
  handlePointerSample,
  handleClickSample,
  handleConfigChange,
  handleModeChange,
  mount,
  unmount,
  getState,
  getTicket,
} = session;

/** Localized countdown text (localized unit, e.g. "58s"); falls back to 0 before the first tick. */
const secondsText = computed(() =>
  formatCopy(copy.value.seconds, { seconds: secondsRemaining.value ?? 0 }),
);
/** Accessible name and tooltip for the countdown pill (full localized sentence). */
const timerLabel = computed(() =>
  formatCopy(copy.value.timerLabel, { seconds: secondsRemaining.value ?? 0 }),
);
/** Countdown turns amber in the last 10 seconds; neutral otherwise. */
const expiringSoon = computed(
  () => secondsRemaining.value !== null && secondsRemaining.value <= 10,
);
/** Countdown turns red in the last 5 seconds (overrides the amber warning token set). */
const countdownCritical = computed(
  () => secondsRemaining.value !== null && secondsRemaining.value <= 5,
);
/** Seamless ALLOW has no challenge object; verify PASS keeps it, selecting the right hint. */
const successHint = computed(() =>
  challenge.value === null ? copy.value.allowSuccessHint : copy.value.successHint,
);
/**
 * Footer line chosen by phase/interaction: the ready instruction, retry hint,
 * protection line or idle tagline.
 */
const footerHint = computed(() => {
  if (status.value === 'ready' && challenge.value) {
    switch (challenge.value.interaction) {
      case 'slide':
        return copy.value.slideHint;
      case 'click':
        return copy.value.clickHint;
      case 'sequence-click':
        return copy.value.sequenceHint;
      case 'rotate':
        return copy.value.rotateHint;
      case 'pair-click':
        return copy.value.pairHint;
      case 'number':
        return copy.value.numberHint;
      default:
        return copy.value.idleHint;
    }
  }
  if (status.value === 'error' || status.value === 'blocked') return copy.value.errorRetryHint;
  if (status.value === 'success') return copy.value.protectedBy;
  if (status.value === 'loading' || status.value === 'verifying') return copy.value.protectedBy;
  return copy.value.idleHint;
});

// Request-affecting props (deep headers, normalized locale/profile/timeout) invalidate and reload.
watch(
  () =>
    [
      props.apiBase,
      props.scene,
      props.siteKey,
      props.theme,
      props.locale,
      props.preferredType,
      props.preferredRecipe,
      props.telemetryLevel,
      props.requestTimeoutMs,
      props.autoLoad,
      props.headers,
    ] as const,
  () => handleConfigChange(),
  { deep: true },
);

// Switching to inline force-closes an open modal and releases its scroll lock.
watch(
  () => props.mode,
  () => handleModeChange(),
);

// autoLoad starts the first challenge only once the component is mounted.
onMounted(() => mount());

// Abort requests, clear timers and release the modal scroll lock.
onBeforeUnmount(() => unmount());

// Imperative API; names and return types mirror KestrelCaptchaExpose.
defineExpose<KestrelCaptchaExpose>({
  refresh,
  reset,
  open,
  close,
  getState,
  getTicket,
});
</script>

<template>
  <!-- Modal cards teleport to body to escape clipping/stacking contexts; inline cards render in place. -->
  <Teleport to="body" :disabled="!isModal">
    <div
      v-if="visible"
      class="kestrel-captcha"
      :class="[`kestrel-captcha--${mode}`, `kestrel-captcha--${status}`]"
      :data-appearance="appearance"
      :data-state="status"
      :data-kestrel-ready="status === 'ready' ? 'true' : 'false'"
      :data-locale="activeLocale"
      :data-mode="mode"
      :data-interaction="challenge?.interaction"
      :data-challenge-type="challenge?.type"
      @click.self="onBackdropClick"
      @keydown="onRootKeydown"
    >
      <!-- Labelled card: role=region inline / role=dialog modal; tabindex=-1 enables programmatic focus and the focus-trap fallback. -->
      <section
        ref="cardEl"
        class="k-card"
        :role="isModal ? 'dialog' : 'region'"
        :aria-modal="isModal ? 'true' : undefined"
        :aria-labelledby="titleId"
        :aria-busy="status === 'loading' || status === 'verifying' ? 'true' : undefined"
        :data-state="status"
        :data-kestrel-ready="status === 'ready' ? 'true' : 'false'"
        :data-locale="activeLocale"
        tabindex="-1"
      >
        <header class="k-head">
          <div class="k-head__brand">
            <template v-if="showBranding">
              <span v-if="$slots.brand" class="k-head__custom-brand"><slot name="brand" /></span>
              <template v-else>
                <BrandMark :size="28" :appearance="appearance" />
                <span class="k-head__wordmark">{{ copy.brand }}</span>
              </template>
              <span class="k-head__sep" aria-hidden="true"></span>
            </template>
            <h2 :id="titleId" class="k-title">{{ resolvedTitle }}</h2>
          </div>
          <div class="k-head__actions">
            <!-- Neutral timer pill; turns amber at <=10s and red at <=5s via state classes. -->
            <span
              v-if="status === 'ready' && secondsRemaining !== null"
              class="k-countdown"
              :class="{ 'is-warning': expiringSoon, 'is-danger': countdownCritical }"
              role="timer"
              aria-live="off"
              :aria-label="timerLabel"
              :title="timerLabel"
            >
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
                <circle
                  cx="12"
                  cy="12"
                  r="8.25"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <path
                  d="M12 7.75V12l2.9 1.7"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span>{{ secondsText }}</span>
            </span>
            <button
              v-if="showRefresh"
              type="button"
              class="k-icon-btn"
              :aria-label="copy.refresh"
              :title="copy.refresh"
              @click="refresh"
            >
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" focusable="false">
                <path
                  d="M19.5 8.5A8 8 0 1 0 20 14M19.5 4.5v4h-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              v-if="isModal"
              type="button"
              class="k-icon-btn k-close"
              :aria-label="copy.close"
              :title="copy.close"
              :disabled="status === 'verifying'"
              @click="close"
            >
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" focusable="false">
                <path
                  d="m6.5 6.5 11 11m0-11-11 11"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.9"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          </div>
        </header>

        <!-- Body renders exactly one lifecycle block at a time (loading / idle / success / stage / error panel). -->
        <div class="k-body">
          <!-- Loading: skeleton is decorative; the visible label is a live status region. -->
          <div v-if="status === 'loading'" class="k-loading">
            <div class="k-skeleton" aria-hidden="true">
              <div class="k-skeleton__line k-skeleton__line--prompt"></div>
              <div class="k-skeleton__canvas"></div>
              <div class="k-skeleton__line k-skeleton__line--rail"></div>
            </div>
            <div class="k-loading__label" role="status">
              <span class="k-spinner k-spinner--sm" aria-hidden="true"></span>
              <span>{{ copy.loading }}</span>
            </div>
          </div>

          <!-- Idle (autoLoad=false): explain the start action and reuse the brand mark. -->
          <div v-else-if="status === 'idle' && !challenge" class="k-idle">
            <div v-if="showBranding && !$slots.brand" class="k-idle__mark" aria-hidden="true">
              <BrandMark :size="46" :appearance="appearance" />
            </div>
            <p class="k-idle__hint">{{ copy.startHint }}</p>
            <button type="button" class="k-btn k-btn--primary k-start" @click="loadChallenge">
              {{ copy.start }}
            </button>
          </div>

          <!-- Success: polite live region with the green check badge, title and outcome-specific hint. -->
          <div v-else-if="status === 'success'" class="k-success" role="status" aria-live="polite">
            <div class="k-success__badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" focusable="false">
                <path
                  d="m5.5 12.5 4.2 4.2L18.8 7.6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <p class="k-success__title">{{ copy.successTitle }}</p>
            <p class="k-success__hint">{{ successHint }}</p>
          </div>

          <!-- Challenge stage: server-localized prompt and the interaction for the current type. -->
          <div v-else-if="challenge" class="k-stage">
            <p class="k-prompt" aria-live="polite">{{ challenge.prompt.text }}</p>

            <!-- One interaction component per challenge.interaction; :key remounts it on every new challenge or retry attempt. -->
            <SlideInteraction
              v-if="challenge.interaction === 'slide'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @submit="onInteractionSubmit"
            />
            <ClickInteraction
              v-else-if="challenge.interaction === 'click'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @click-sample="handleClickSample"
              @submit="onInteractionSubmit"
            />
            <SequenceClickInteraction
              v-else-if="challenge.interaction === 'sequence-click'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @click-sample="handleClickSample"
              @submit="onInteractionSubmit"
            />
            <RotateInteraction
              v-else-if="challenge.interaction === 'rotate'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @submit="onInteractionSubmit"
            />
            <PairClickInteraction
              v-else-if="challenge.interaction === 'pair-click'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @click-sample="handleClickSample"
              @submit="onInteractionSubmit"
            />
            <NumberPadInteraction
              v-else-if="challenge.interaction === 'number'"
              :key="interactionKey"
              :challenge="challenge"
              :disabled="isLocked"
              :locale="activeLocale"
              @interact="handleInteract"
              @pointer-sample="handlePointerSample"
              @click-sample="handleClickSample"
              @submit="onInteractionSubmit"
            />

            <!-- Verify-time error/blocked overlay: alert role; auto-retry swaps the retry button for a spinner. -->
            <div
              v-if="showErrorOverlay"
              class="k-overlay"
              :class="{ 'k-overlay--shake': autoRetryPending }"
              role="alert"
            >
              <div class="k-overlay__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="24" height="24" focusable="false">
                  <path
                    d="M12 7.5v5.2m0 3.4v.2M10.3 3.9 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
              <p class="k-overlay__title">{{ copy.errorTitle }}</p>
              <p class="k-overlay__message">{{ errorState?.message }}</p>
              <div v-if="autoRetryPending" class="k-overlay__auto" role="status">
                <span class="k-spinner k-spinner--sm" aria-hidden="true"></span>
                <span>{{ copy.autoRetrying }}</span>
              </div>
              <button
                v-else
                type="button"
                class="k-btn k-btn--primary k-retry"
                @click="handleRetry"
              >
                {{ copy.retry }}
              </button>
            </div>

            <!-- Verifying overlay: polite status while /v1/verify is in flight. -->
            <div
              v-else-if="status === 'verifying'"
              class="k-overlay k-overlay--busy"
              role="status"
              aria-live="polite"
            >
              <span class="k-spinner" aria-hidden="true"></span>
              <p class="k-overlay__message">{{ copy.verifying }}</p>
            </div>
          </div>

          <!-- Load-time error/blocked panel (no challenge loaded): alert role, localized message and retry. -->
          <div
            v-else-if="status === 'error' || status === 'blocked'"
            class="k-error-panel"
            role="alert"
          >
            <div class="k-state-icon k-state-icon--error" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24" focusable="false">
                <path
                  d="M12 7.5v5.2m0 3.4v.2M10.3 3.9 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <p class="k-error-title">{{ copy.errorTitle }}</p>
            <p class="k-error-message">{{ errorState?.message }}</p>
            <button type="button" class="k-btn k-btn--primary k-retry" @click="handleRetry">
              {{ copy.retry }}
            </button>
          </div>
        </div>

        <footer class="k-foot">
          <span class="k-foot__hint">{{ footerHint }}</span>
          <span v-if="showBranding && !$slots.brand" class="k-foot__brand">
            <BrandMark :size="16" :appearance="appearance" />
            <span>{{ copy.brand }}</span>
          </span>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style src="../styles.css"></style>
