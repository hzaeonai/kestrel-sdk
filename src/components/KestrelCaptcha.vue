<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BrandMark from './BrandMark.vue';
import ClickInteraction from './ClickInteraction.vue';
import NumberPadInteraction from './NumberPadInteraction.vue';
import PairClickInteraction from './PairClickInteraction.vue';
import RotateInteraction from './RotateInteraction.vue';
import SequenceClickInteraction from './SequenceClickInteraction.vue';
import SlideInteraction from './SlideInteraction.vue';
import { buildChallengeRequest, requestChallenge, requestVerify } from '../client';
import { KestrelRequestError } from '../errors';
import { formatCopy, getCopy, getErrorMessage, normalizeLocale } from '../i18n';
import {
  AUTO_REFRESH_ERROR_CODES,
  BLOCKED_ERROR_CODES,
  TRANSPORT_ERROR_CODES,
  isCancelledError,
  parseChallengeResponse,
  parseVerifyResponse,
  serializeAnswer,
} from '../protocol';
import { buildTelemetry, collectSignals, monotonicNow } from '../telemetry';
import {
  API_VERSION,
  type CaptchaAnswer,
  type CaptchaErrorEvent,
  type CaptchaErrorState,
  type CaptchaStatus,
  type ChallengeData,
  type ClickSample,
  type FailedEvent,
  type KestrelCaptchaExpose,
  type KestrelCaptchaProps,
  type KestrelCaptchaState,
  type LoadedEvent,
  type RelativePoint,
  type TrackClick,
  type TrackPoint,
  type VerifiedEvent,
  type VerifyRequest,
} from '../types';
import { clamp01 } from '../utils';

const props = withDefaults(defineProps<KestrelCaptchaProps>(), {
  apiBase: '',
  scene: 'login',
  locale: 'zh-CN',
  mode: 'inline',
  appearance: 'light',
  telemetryLevel: 'full',
  autoLoad: true,
});

const emit = defineEmits<{
  (event: 'verified', payload: VerifiedEvent): void;
  (event: 'failed', payload: FailedEvent): void;
  (event: 'error', payload: CaptchaErrorEvent): void;
  (event: 'loaded', payload: LoadedEvent): void;
  (event: 'closed'): void;
}>();

const instanceId = Math.random().toString(36).slice(2, 8);
const titleId = `kst-title-${instanceId}`;
const activeLocale = computed(() => normalizeLocale(props.locale));
const copy = computed(() => getCopy(activeLocale.value));
const resolvedTitle = computed(() => props.title?.trim() || copy.value.title);
const isModal = computed(() => props.mode === 'modal');

const cardEl = ref<HTMLElement | null>(null);
const status = ref<CaptchaStatus>('idle');
const challenge = ref<ChallengeData | null>(null);
const ticket = ref<string | null>(null);
const expiresIn = ref<number | null>(null);
const secondsRemaining = ref<number | null>(null);
const errorState = ref<CaptchaErrorState | null>(null);
const answer = ref<CaptchaAnswer | null>(null);
const autoRetryPending = ref(false);
const modalOpen = ref(false);
const attemptKey = ref(0);
const epoch = ref(0);

let mounted = false;
let loadController: AbortController | null = null;
let verifyController: AbortController | null = null;
let autoRetryTimer: ReturnType<typeof setTimeout> | null = null;
let expiryInterval: ReturnType<typeof setInterval> | null = null;
let expiresAt = 0;
let interactionStartedAt: number | null = null;
let pointerTrack: TrackPoint[] = [];
let clickTrack: TrackClick[] = [];
let previouslyFocused: HTMLElement | null = null;
let previousBodyOverflow: string | null = null;

const visible = computed(() => props.mode === 'inline' || modalOpen.value);
const interactionKey = computed(
  () => `${challenge.value?.challengeId ?? 'none'}:${attemptKey.value}`,
);
const isLocked = computed(() => status.value !== 'ready');
const showRefresh = computed(
  () =>
    status.value === 'ready' ||
    status.value === 'success' ||
    (challenge.value !== null && (status.value === 'error' || status.value === 'blocked')),
);
const showErrorOverlay = computed(
  () => challenge.value !== null && (status.value === 'error' || status.value === 'blocked'),
);
const secondsText = computed(() =>
  formatCopy(copy.value.seconds, { seconds: secondsRemaining.value ?? 0 }),
);
const timerLabel = computed(() =>
  formatCopy(copy.value.timerLabel, { seconds: secondsRemaining.value ?? 0 }),
);
const expiringSoon = computed(
  () => secondsRemaining.value !== null && secondsRemaining.value <= 10,
);
const countdownCritical = computed(
  () => secondsRemaining.value !== null && secondsRemaining.value <= 5,
);
const successHint = computed(() =>
  challenge.value === null ? copy.value.allowSuccessHint : copy.value.successHint,
);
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

function clearAutoRetry(): void {
  if (autoRetryTimer !== null) {
    clearTimeout(autoRetryTimer);
    autoRetryTimer = null;
  }
}

function clearExpiry(): void {
  if (expiryInterval !== null) {
    clearInterval(expiryInterval);
    expiryInterval = null;
  }
}

function clearTimers(): void {
  clearAutoRetry();
  clearExpiry();
}

function resetTelemetry(): void {
  interactionStartedAt = null;
  pointerTrack = [];
  clickTrack = [];
}

function ensureInteractionStart(): void {
  if (interactionStartedAt === null) interactionStartedAt = monotonicNow();
}

function elapsedNow(): number {
  return interactionStartedAt === null
    ? 0
    : Math.max(0, Math.round(monotonicNow() - interactionStartedAt));
}

function handleInteract(): void {
  ensureInteractionStart();
}

function handlePointerSample(point: RelativePoint): void {
  ensureInteractionStart();
  pointerTrack.push({
    x: clamp01(point.x),
    y: clamp01(point.y),
    t: elapsedNow(),
  });
}

function handleClickSample(sample: ClickSample): void {
  ensureInteractionStart();
  clickTrack.push({
    x: clamp01(sample.x),
    y: clamp01(sample.y),
    t: elapsedNow(),
    n: Number.isFinite(sample.n) ? Math.max(1, Math.round(sample.n)) : clickTrack.length + 1,
  });
}

function scheduleAutoRetry(): void {
  clearAutoRetry();
  autoRetryPending.value = true;
  const delay = 900 + Math.round(Math.random() * 500);
  autoRetryTimer = setTimeout(() => {
    autoRetryTimer = null;
    if (!mounted) return;
    void loadChallenge();
  }, delay);
}

function expireCurrentChallenge(): void {
  if (status.value !== 'ready' || !challenge.value) return;
  clearExpiry();
  const message = getErrorMessage('KESTREL_EXPIRED', activeLocale.value);
  errorState.value = { code: 'KESTREL_EXPIRED', message };
  status.value = 'error';
  answer.value = null;
  attemptKey.value += 1;
  emit('failed', { code: 'KESTREL_EXPIRED', message });
  scheduleAutoRetry();
}

function startExpiry(seconds: number): void {
  clearExpiry();
  expiresAt = Date.now() + Math.max(1, seconds) * 1000;
  secondsRemaining.value = Math.max(0, Math.ceil(seconds));
  expiryInterval = setInterval(() => {
    const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
    if (remaining !== secondsRemaining.value) secondsRemaining.value = remaining;
    if (remaining <= 0) {
      clearExpiry();
      if (status.value === 'ready' && challenge.value) expireCurrentChallenge();
    }
  }, 250);
}

function handleRequestFailure(error: unknown, phase: 'load' | 'verify'): void {
  if (isCancelledError(error)) return;
  const requestError =
    error instanceof KestrelRequestError
      ? error
      : new KestrelRequestError(
          'KESTREL_UNKNOWN',
          error instanceof Error ? error.message : 'Unknown verification error.',
          { transport: true, cause: error },
        );
  const code = requestError.code;
  const message = getErrorMessage(code, activeLocale.value, requestError.message);
  errorState.value = { code, message };
  const isTransport = requestError.transport || TRANSPORT_ERROR_CODES.has(code);

  if (isTransport) {
    status.value = 'error';
    emit('error', { code, message });
    return;
  }

  status.value = BLOCKED_ERROR_CODES.has(code) ? 'blocked' : 'error';
  emit('failed', { code, message });
  if (phase === 'verify' && AUTO_REFRESH_ERROR_CODES.has(code)) scheduleAutoRetry();
}

async function loadChallenge(): Promise<void> {
  if (!mounted) return;

  const myEpoch = epoch.value + 1;
  epoch.value = myEpoch;
  loadController?.abort();
  verifyController?.abort();
  loadController = null;
  verifyController = null;
  clearTimers();
  autoRetryPending.value = false;

  ticket.value = null;
  answer.value = null;
  errorState.value = null;
  challenge.value = null;
  expiresIn.value = null;
  secondsRemaining.value = null;
  resetTelemetry();
  attemptKey.value += 1;
  status.value = 'loading';

  const controller = new AbortController();
  loadController = controller;

  try {
    const raw = await requestChallenge(
      props.apiBase,
      buildChallengeRequest({
        scene: props.scene,
        locale: activeLocale.value,
        siteKey: props.siteKey,
        theme: props.theme,
        preferredType: props.preferredType,
        preferredRecipe: props.preferredRecipe,
        telemetryLevel: props.telemetryLevel,
      }),
      {
        headers: props.headers,
        signal: controller.signal,
      },
    );
    if (myEpoch !== epoch.value) return;
    loadController = null;

    const response = parseChallengeResponse(raw);
    if (response.decision === 'ALLOW') {
      ticket.value = response.ticket;
      expiresIn.value = response.expiresIn;
      secondsRemaining.value = null;
      status.value = 'success';
      emit('verified', { ticket: response.ticket, expiresIn: response.expiresIn });
      return;
    }

    challenge.value = response;
    expiresIn.value = response.expiresIn;
    status.value = 'ready';
    resetTelemetry();
    attemptKey.value += 1;
    startExpiry(response.expiresIn);
    emit('loaded', {
      challengeId: response.challengeId,
      type: response.type,
      interaction: response.interaction,
      prompt: response.prompt,
    });
  } catch (error) {
    if (myEpoch !== epoch.value) return;
    if (isCancelledError(error)) return;
    loadController = null;
    handleRequestFailure(error, 'load');
  }
}

async function onInteractionSubmit(submitted: CaptchaAnswer): Promise<void> {
  if (status.value !== 'ready' || !challenge.value) return;

  const activeChallenge = challenge.value;
  const myEpoch = epoch.value;
  const cleanAnswer = serializeAnswer(submitted);
  clearExpiry();
  autoRetryPending.value = false;
  status.value = 'verifying';
  answer.value = cleanAnswer;
  ensureInteractionStart();

  const telemetry = buildTelemetry({
    startTime: interactionStartedAt,
    pointer: pointerTrack,
    clicks: clickTrack,
    signals: collectSignals(props.telemetryLevel),
    locale: activeLocale.value,
  });
  const request: VerifyRequest = {
    apiVersion: API_VERSION,
    challengeId: activeChallenge.challengeId,
    answer: cleanAnswer,
    telemetry,
  };

  verifyController?.abort();
  const controller = new AbortController();
  verifyController = controller;

  try {
    const raw = await requestVerify(props.apiBase, request, {
      headers: props.headers,
      signal: controller.signal,
    });
    if (myEpoch !== epoch.value) return;
    verifyController = null;

    const response = parseVerifyResponse(raw);
    ticket.value = response.ticket;
    expiresIn.value = response.expiresIn;
    secondsRemaining.value = null;
    status.value = 'success';
    emit('verified', {
      ticket: response.ticket,
      expiresIn: response.expiresIn,
      challengeId: activeChallenge.challengeId,
      type: activeChallenge.type,
    });
  } catch (error) {
    if (myEpoch !== epoch.value) return;
    if (isCancelledError(error)) return;
    verifyController = null;
    answer.value = null;
    attemptKey.value += 1;
    handleRequestFailure(error, 'verify');
  }
}

function handleRetry(): void {
  if (status.value !== 'error' && status.value !== 'blocked') return;
  void loadChallenge();
}

async function refresh(): Promise<void> {
  if (!mounted) return;
  await loadChallenge();
}

async function reset(): Promise<void> {
  if (!mounted) return;
  await loadChallenge();
}

function lockBodyScroll(): void {
  if (typeof document === 'undefined' || previousBodyOverflow !== null) return;
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
}

function unlockBodyScroll(): void {
  if (typeof document === 'undefined' || previousBodyOverflow === null) return;
  document.body.style.overflow = previousBodyOverflow;
  previousBodyOverflow = null;
}

function open(): void {
  if (props.mode !== 'modal' || modalOpen.value) return;
  modalOpen.value = true;
  if (typeof document !== 'undefined') {
    previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockBodyScroll();
  }
  void nextTick(() => cardEl.value?.focus({ preventScroll: true }));
  if (status.value === 'idle' || status.value === 'error' || status.value === 'blocked') {
    void loadChallenge();
  }
}

function close(): void {
  if (props.mode !== 'modal' || !modalOpen.value || status.value === 'verifying') return;
  modalOpen.value = false;
  unlockBodyScroll();
  clearAutoRetry();
  autoRetryPending.value = false;

  if (status.value === 'loading') {
    epoch.value += 1;
    loadController?.abort();
    loadController = null;
    challenge.value = null;
    errorState.value = null;
    resetTelemetry();
    attemptKey.value += 1;
    status.value = 'idle';
  }

  emit('closed');
  const target = previouslyFocused;
  previouslyFocused = null;
  void nextTick(() => {
    if (target && target.isConnected) target.focus({ preventScroll: true });
  });
}

function onBackdropClick(): void {
  if (props.mode === 'modal') close();
}

function onRootKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (props.mode === 'modal' && modalOpen.value) {
      event.stopPropagation();
      if (status.value !== 'verifying') {
        event.preventDefault();
        close();
      }
    }
    return;
  }
  if (event.key !== 'Tab' || props.mode !== 'modal' || !modalOpen.value) return;

  const card = cardEl.value;
  if (!card) return;
  const focusable = Array.from(
    card.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => element.offsetParent !== null || element === document.activeElement);
  if (focusable.length === 0) {
    event.preventDefault();
    card.focus({ preventScroll: true });
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === card)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

function handleConfigChange(): void {
  if (!mounted) return;
  epoch.value += 1;
  loadController?.abort();
  verifyController?.abort();
  loadController = null;
  verifyController = null;
  clearTimers();
  autoRetryPending.value = false;
  ticket.value = null;
  answer.value = null;
  errorState.value = null;
  challenge.value = null;
  expiresIn.value = null;
  secondsRemaining.value = null;
  resetTelemetry();
  attemptKey.value += 1;

  if (props.autoLoad || (props.mode === 'modal' && modalOpen.value)) {
    void loadChallenge();
  } else {
    status.value = 'idle';
  }
}

function getState(): KestrelCaptchaState {
  return {
    status: status.value,
    challengeId: challenge.value?.challengeId ?? null,
    type: challenge.value?.type ?? null,
    interaction: challenge.value?.interaction ?? null,
    prompt: challenge.value?.prompt ?? null,
    ticket: ticket.value,
    expiresIn: expiresIn.value,
    secondsRemaining: secondsRemaining.value,
    error: errorState.value ? { ...errorState.value } : null,
    answer: answer.value,
  };
}

function getTicket(): string | null {
  return ticket.value;
}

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
      props.autoLoad,
      props.headers,
    ] as const,
  () => handleConfigChange(),
  { deep: true },
);

watch(
  () => props.mode,
  (mode) => {
    if (mode === 'inline' && modalOpen.value) {
      modalOpen.value = false;
      unlockBodyScroll();
    }
  },
);

onMounted(() => {
  mounted = true;
  if (props.autoLoad) void loadChallenge();
});

onBeforeUnmount(() => {
  mounted = false;
  epoch.value += 1;
  loadController?.abort();
  verifyController?.abort();
  loadController = null;
  verifyController = null;
  clearTimers();
  if (modalOpen.value) modalOpen.value = false;
  unlockBodyScroll();
});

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
            <BrandMark :size="28" :appearance="appearance" />
            <h2 :id="titleId" class="k-title">{{ resolvedTitle }}</h2>
          </div>
          <div class="k-head__actions">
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

        <div class="k-body">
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

          <div v-else-if="status === 'idle' && !challenge" class="k-idle">
            <div class="k-idle__mark" aria-hidden="true">
              <BrandMark :size="46" :appearance="appearance" />
            </div>
            <p class="k-idle__hint">{{ copy.startHint }}</p>
            <button type="button" class="k-btn k-btn--primary k-start" @click="loadChallenge">
              {{ copy.start }}
            </button>
          </div>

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

          <div v-else-if="challenge" class="k-stage">
            <p class="k-prompt" aria-live="polite">{{ challenge.prompt.text }}</p>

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
              @submit="onInteractionSubmit"
            />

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
          <span class="k-foot__brand">
            <BrandMark :size="14" :appearance="appearance" />
            <span>{{ copy.brand }}</span>
          </span>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style src="../styles.css"></style>
