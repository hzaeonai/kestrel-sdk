<script setup lang="ts">
/**
 * KestrelCaptcha — root card, state machine and public component API.
 *
 * Owns request epochs/AbortControllers, TTL countdown, verify/retry policy,
 * modal accessibility (region/dialog, focus trap, scroll lock) and telemetry
 * assembly. All visible copy comes from the active locale dictionary.
 *
 * QA/host hooks: root `.kestrel-captcha` exposes `data-state`,
 * `data-kestrel-ready` ("true" only while ready), `data-locale`, `data-mode`,
 * `data-interaction`, `data-challenge-type`, `data-appearance`; `.k-card`
 * repeats `data-state` / `data-kestrel-ready` / `data-locale`.
 */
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

// Defaults mirror the public API; `locale` stays free-form and is normalized below.
const props = withDefaults(defineProps<KestrelCaptchaProps>(), {
  apiBase: '',
  scene: 'login',
  locale: 'zh-CN',
  mode: 'inline',
  appearance: 'light',
  telemetryLevel: 'full',
  autoLoad: true,
});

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

// Card root gets programmatic focus on modal open and bounds the focus trap.
const cardEl = ref<HTMLElement | null>(null);
// Single source of truth for lifecycle, template branches and data attributes.
const status = ref<CaptchaStatus>('idle');
// Stays set after a verify failure so the error overlay can cover the stage.
const challenge = ref<ChallengeData | null>(null);
// Ticket from ALLOW or verify PASS; cleared whenever a new load starts.
const ticket = ref<string | null>(null);
// TTL in seconds reported by the server for the current challenge or ticket.
const expiresIn = ref<number | null>(null);
// Countdown for a ready challenge, updated every 250 ms; null outside `ready`.
const secondsRemaining = ref<number | null>(null);
// Localized error only; raw server diagnostics are never rendered.
const errorState = ref<CaptchaErrorState | null>(null);
// Last accepted, serialized answer; cleared on reload or failed verification.
const answer = ref<CaptchaAnswer | null>(null);
// True during the 900–1400 ms auto-retry pause (overlay shows a spinner).
const autoRetryPending = ref(false);
// Visibility flag for modal mode only.
const modalOpen = ref(false);
// Bumped to remount the interaction (new challenge, retry, verify failure).
const attemptKey = ref(0);
// Request generation; async continuations bail when their captured epoch is stale.
const epoch = ref(0);

// Mirrors the mounted state so async continuations can bail out after unmount.
let mounted = false;
// In-flight request controllers, aborted when superseded or torn down.
let loadController: AbortController | null = null;
let verifyController: AbortController | null = null;
// Pending retry and countdown handles, cleared on reload/close/unmount.
let autoRetryTimer: ReturnType<typeof setTimeout> | null = null;
let expiryInterval: ReturnType<typeof setInterval> | null = null;
// Wall-clock deadline for the countdown; seconds are derived with ceil.
let expiresAt = 0;
// Monotonic origin for telemetry timestamps and duration.
let interactionStartedAt: number | null = null;
// Raw per-attempt samples (0..1), down-sampled/capped at submit time.
let pointerTrack: TrackPoint[] = [];
let clickTrack: TrackClick[] = [];
// Focus and scroll restoration for modal mode.
let previouslyFocused: HTMLElement | null = null;
let previousBodyOverflow: string | null = null;

/** Inline cards always render; modal cards only exist in the DOM while open. */
const visible = computed(() => props.mode === 'inline' || modalOpen.value);
/** Remount key: new challenge id or retry attempt resets the interaction's local state. */
const interactionKey = computed(
  () => `${challenge.value?.challengeId ?? 'none'}:${attemptKey.value}`,
);
/** Interaction components receive input only when a challenge is ready. */
const isLocked = computed(() => status.value !== 'ready');
/** Refresh is shown while ready/success, or over a still-loaded error/blocked challenge. */
const showRefresh = computed(
  () =>
    status.value === 'ready' ||
    status.value === 'success' ||
    (challenge.value !== null && (status.value === 'error' || status.value === 'blocked')),
);
/** Loaded challenge + error/blocked → overlay; otherwise the standalone error panel. */
const showErrorOverlay = computed(
  () => challenge.value !== null && (status.value === 'error' || status.value === 'blocked'),
);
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

/** Latch the interaction start on the first real interaction, not on challenge load. */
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

/** Clamp pointer samples to 0..1 and stamp elapsed ms since the first interaction. */
function handlePointerSample(point: RelativePoint): void {
  ensureInteractionStart();
  pointerTrack.push({
    x: clamp01(point.x),
    y: clamp01(point.y),
    t: elapsedNow(),
  });
}

/** Store clicks with a one-based attempt index; invalid `n` falls back to list length + 1. */
function handleClickSample(sample: ClickSample): void {
  ensureInteractionStart();
  clickTrack.push({
    x: clamp01(sample.x),
    y: clamp01(sample.y),
    t: elapsedNow(),
    n: Number.isFinite(sample.n) ? Math.max(1, Math.round(sample.n)) : clickTrack.length + 1,
  });
}

/**
 * Delay the replacement challenge 900–1400 ms so the user can read the
 * message and the server is not hammered; the overlay shows a spinner.
 */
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

/** Local TTL expiry mirrors KESTREL_EXPIRED: failed event, cleared answer, auto-reload. */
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

/** Poll the wall-clock deadline every 250 ms (ceil seconds) and expire only while ready. */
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

/**
 * Localize any failure and route it: cancelled → ignored; transport → `error`;
 * structured → `failed`, with blocked codes entering `blocked`. Only verify-phase
 * mismatch/expired auto-retries. Unknown exceptions become transport `KESTREL_UNKNOWN`;
 * the raw server message is never displayed.
 */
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

/**
 * Load a fresh challenge: bump `epoch`, abort prior work, clear timers and reset
 * ticket/answer/error before `loading`. After each await a stale epoch is discarded.
 * ALLOW → success + `verified`; CHALLENGE → ready + TTL countdown + `loaded`.
 */
async function loadChallenge(): Promise<void> {
  if (!mounted) return;

  const myEpoch = epoch.value + 1;
  epoch.value = myEpoch;
  // A reload invalidates both an in-flight challenge request and any pending
  // verification; their late responses must not touch the new state.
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
    // Discard stale responses before parsing so an old payload can never
    // overwrite a newer challenge or fire duplicate events.
    if (myEpoch !== epoch.value) return;
    loadController = null;

    const response = parseChallengeResponse(raw);
    if (response.decision === 'ALLOW') {
      // Seamless approval: no challenge is shown, and `challenge` stays null
      // so success copy picks the allow-specific hint.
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
    // Telemetry starts fresh for the new attempt; bumping `attemptKey`
    // remounts the interaction component (clearing old markers/angles).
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
    // Stale or cancelled loads are expected; only the current, non-cancelled
    // failure is reported to the user and emitted.
    if (myEpoch !== epoch.value) return;
    if (isCancelledError(error)) return;
    loadController = null;
    handleRequestFailure(error, 'load');
  }
}

/**
 * Verify an answer from `ready` only: serialize it, stop the countdown, enter
 * `verifying` and snapshot telemetry. PASS → success + `verified`; failures clear the
 * answer, remount the interaction and use the shared failure handler. Stale/cancelled
 * responses are ignored.
 */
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
    // A refresh/retry/config change during verification makes this response stale.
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
    // Re-enable the stage before handling the failure; the parent either shows
    // an overlay (error/blocked) or schedules an auto-retry with a new challenge.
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

/** Lock body scroll for the modal, remembering the previous overflow value (idempotent). */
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

/**
 * Exposed (modal only): open, remember focus, lock scroll, focus the card next tick,
 * and load from idle/error/blocked. Existing ready/verifying challenges are kept.
 */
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

/**
 * Exposed (modal only): ignore while verifying; close, unlock scroll, cancel retry,
 * abort an in-flight load back to idle, emit `closed`, restore focus.
 */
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

/**
 * Escape closes an open modal unless verifying; Tab traps focus inside the card
 * (Shift+Tab wraps backwards, empty focusables fall back to the card).
 */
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
  // Only visible interactive elements participate; keep the active element even with null offsetParent.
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

/**
 * Request-affecting prop change: abort/clear everything, reload when autoLoad
 * (or an open modal), else drop to idle.
 */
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

/** Public snapshot; challenge/error fields are nullable and the error object is copied. */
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

// Request-affecting props (deep headers) invalidate and reload; locale changes refetch in the new language.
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

// Switching to inline force-closes an open modal and releases its scroll lock.
watch(
  () => props.mode,
  (mode) => {
    if (mode === 'inline' && modalOpen.value) {
      modalOpen.value = false;
      unlockBodyScroll();
    }
  },
);

// autoLoad starts the first challenge; `mounted` must be true before the async load begins.
onMounted(() => {
  mounted = true;
  if (props.autoLoad) void loadChallenge();
});

// Abort requests, clear timers, hide modal and release scroll; bumping epoch neutralizes late responses.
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
        <!-- Header: canonical Kestrel wordmark lockup, then the localized feature title
             as a secondary label. Page titles are never used as the brand mark. -->
        <header class="k-head">
          <div class="k-head__brand">
            <BrandMark :size="28" :appearance="appearance" />
            <span class="k-head__wordmark">{{ copy.brand }}</span>
            <span class="k-head__sep" aria-hidden="true"></span>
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
            <div class="k-idle__mark" aria-hidden="true">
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

        <!-- Footer: localized instruction/tagline plus the localized brand line (the card's only wordmark). -->
        <footer class="k-foot">
          <span class="k-foot__hint">{{ footerHint }}</span>
          <span class="k-foot__brand">
            <BrandMark :size="16" :appearance="appearance" />
            <span>{{ copy.brand }}</span>
          </span>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style src="../styles.css"></style>
