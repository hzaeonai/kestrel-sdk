/**
 * Challenge session state machine: request epochs/AbortControllers, challenge
 * and verify lifecycles, TTL countdown, delayed auto-retry, failure routing,
 * modal open/close visibility and the public state/ticket getters.
 *
 * The component supplies reactive props, the normalized locale/profile/timeout
 * inputs and its typed event emitters; focus/scroll mechanics live in
 * `useModalFocus`, sampling in `useBehaviorTelemetry` and expiry timing in
 * `useCountdown`. No DOM is required beyond the modal helpers.
 */
import { computed, nextTick, ref, type ComputedRef, type Ref } from 'vue';
import { buildChallengeRequest, requestChallenge, requestVerify } from '../client';
import { KestrelRequestError } from '../errors';
import { getErrorMessage } from '../i18n';
import {
  AUTO_REFRESH_ERROR_CODES,
  BLOCKED_ERROR_CODES,
  TRANSPORT_ERROR_CODES,
  isCancelledError,
  parseChallengeResponse,
  parseVerifyResponse,
  serializeAnswer,
} from '../protocol';
import {
  API_VERSION,
  type CaptchaAppearance,
  type CaptchaAnswer,
  type CaptchaErrorEvent,
  type CaptchaErrorState,
  type CaptchaMode,
  type CaptchaStatus,
  type ChallengeData,
  type ClickSample,
  type FailedEvent,
  type KestrelCaptchaProps,
  type KestrelCaptchaState,
  type LoadedEvent,
  type RelativePoint,
  type TelemetryLevel,
  type VerifiedEvent,
  type VerifyRequest,
} from '../types';
import { useBehaviorTelemetry } from './useBehaviorTelemetry';
import { useCountdown } from './useCountdown';
import { useModalFocus } from './useModalFocus';

/** Minimum auto-retry pause after a verification failure (ms). */
export const AUTO_RETRY_MIN_DELAY_MS = 900;
/** Extra random jitter added to the auto-retry pause (ms). */
export const AUTO_RETRY_JITTER_MS = 500;

/** Typed component event sinks handed in by the root SFC. */
export interface CaptchaSessionEvents {
  verified: (event: VerifiedEvent) => void;
  failed: (event: FailedEvent) => void;
  error: (event: CaptchaErrorEvent) => void;
  loaded: (event: LoadedEvent) => void;
  closed: () => void;
}

/** Props after the root `withDefaults` call has resolved every defaulted field. */
export interface ResolvedCaptchaProps extends KestrelCaptchaProps {
  apiBase: string;
  scene: string;
  locale: string;
  mode: CaptchaMode;
  appearance: CaptchaAppearance;
  telemetryLevel: TelemetryLevel;
  requestTimeoutMs: number;
  autoLoad: boolean;
}

export interface UseCaptchaSessionOptions {
  /** Reactive component props (the root's `defineProps` result). */
  props: Readonly<ResolvedCaptchaProps>;
  /** Normalized active locale. */
  locale: ComputedRef<string>;
  /** Effective telemetry profile (`full` / `minimal` / `off`). */
  telemetryLevel: ComputedRef<TelemetryLevel>;
  /** Validated per-request timeout in milliseconds. */
  requestTimeoutMs: ComputedRef<number>;
  emit: CaptchaSessionEvents;
}

export interface CaptchaSession {
  status: Ref<CaptchaStatus>;
  challenge: Ref<ChallengeData | null>;
  errorState: Ref<CaptchaErrorState | null>;
  autoRetryPending: Ref<boolean>;
  secondsRemaining: Ref<number | null>;
  /** Bound by the root template on `<section ref="cardEl">`. */
  cardEl: Ref<HTMLElement | null>;
  /** Inline cards always render; modal cards only exist while open. */
  visible: ComputedRef<boolean>;
  /** Remount key for the interaction: new challenge id or retry attempt. */
  interactionKey: ComputedRef<string>;
  /** Interaction components receive input only when a challenge is ready. */
  isLocked: ComputedRef<boolean>;
  /** Refresh is shown while ready/success, or over a still-loaded error/blocked challenge. */
  showRefresh: ComputedRef<boolean>;
  /** Loaded challenge + error/blocked → overlay; otherwise the standalone error panel. */
  showErrorOverlay: ComputedRef<boolean>;
  loadChallenge: () => Promise<void>;
  handleRetry: () => void;
  refresh: () => Promise<void>;
  reset: () => Promise<void>;
  open: () => void;
  close: () => void;
  onBackdropClick: () => void;
  onRootKeydown: (event: KeyboardEvent) => void;
  onInteractionSubmit: (submitted: CaptchaAnswer) => Promise<void>;
  handleInteract: () => void;
  handlePointerSample: (point: RelativePoint) => void;
  handleClickSample: (sample: ClickSample) => void;
  handleConfigChange: () => void;
  handleModeChange: () => void;
  /** Called from `onMounted`: starts autoLoad once mounted. */
  mount: () => void;
  /** Called from `onBeforeUnmount`: abort, clear timers, release modal scroll. */
  unmount: () => void;
  getState: () => KestrelCaptchaState;
  getTicket: () => string | null;
}

export function useCaptchaSession(options: UseCaptchaSessionOptions): CaptchaSession {
  const { props, locale, telemetryLevel, requestTimeoutMs, emit } = options;

  // Single source of truth for lifecycle, template branches and data attributes.
  const status = ref<CaptchaStatus>('idle');
  // Stays set after a verify failure so the error overlay can cover the stage.
  const challenge = ref<ChallengeData | null>(null);
  // Ticket from ALLOW or verify PASS; cleared whenever a new load starts.
  const ticket = ref<string | null>(null);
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
  // Card root gets programmatic focus on modal open and bounds the focus trap.
  const cardEl = ref<HTMLElement | null>(null);

  const modalFocus = useModalFocus({ cardEl });
  const telemetry = useBehaviorTelemetry({
    level: () => telemetryLevel.value,
    locale: () => locale.value,
  });
  const countdown = useCountdown({ onExpire: expireCurrentChallenge });
  const { expiresIn, secondsRemaining } = countdown;

  // Mirrors the mounted state so async continuations can bail out after unmount.
  let mounted = false;
  // In-flight request controllers, aborted when superseded or torn down.
  let loadController: AbortController | null = null;
  let verifyController: AbortController | null = null;
  // Pending retry handle, cleared on reload/close/unmount.
  let autoRetryTimer: ReturnType<typeof setTimeout> | null = null;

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

  function clearAutoRetry(): void {
    if (autoRetryTimer !== null) {
      clearTimeout(autoRetryTimer);
      autoRetryTimer = null;
    }
  }

  function clearTimers(): void {
    clearAutoRetry();
    countdown.stop();
  }

  /**
   * Delay the replacement challenge 900–1400 ms so the user can read the
   * message and the server is not hammered; the overlay shows a spinner.
   */
  function scheduleAutoRetry(): void {
    clearAutoRetry();
    autoRetryPending.value = true;
    const delay = AUTO_RETRY_MIN_DELAY_MS + Math.round(Math.random() * AUTO_RETRY_JITTER_MS);
    autoRetryTimer = setTimeout(() => {
      autoRetryTimer = null;
      if (!mounted) return;
      void loadChallenge();
    }, delay);
  }

  /** Local TTL expiry mirrors KESTREL_EXPIRED: failed event, cleared answer, auto-reload. */
  function expireCurrentChallenge(): void {
    if (status.value !== 'ready' || !challenge.value) return;
    countdown.stop();
    const message = getErrorMessage('KESTREL_EXPIRED', locale.value);
    errorState.value = { code: 'KESTREL_EXPIRED', message };
    status.value = 'error';
    answer.value = null;
    attemptKey.value += 1;
    emit.failed({ code: 'KESTREL_EXPIRED', message });
    scheduleAutoRetry();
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
    const message = getErrorMessage(code, locale.value, requestError.message);
    errorState.value = { code, message };
    const isTransport = requestError.transport || TRANSPORT_ERROR_CODES.has(code);

    if (isTransport) {
      status.value = 'error';
      emit.error({ code, message });
      return;
    }

    status.value = BLOCKED_ERROR_CODES.has(code) ? 'blocked' : 'error';
    emit.failed({ code, message });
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
    countdown.reset();
    telemetry.reset();
    attemptKey.value += 1;
    status.value = 'loading';

    const controller = new AbortController();
    loadController = controller;

    try {
      const raw = await requestChallenge(
        props.apiBase,
        buildChallengeRequest({
          scene: props.scene,
          locale: locale.value,
          siteKey: props.siteKey,
          theme: props.theme,
          preferredType: props.preferredType,
          preferredRecipe: props.preferredRecipe,
          telemetryLevel: telemetryLevel.value,
        }),
        {
          headers: props.headers,
          signal: controller.signal,
          timeoutMs: requestTimeoutMs.value,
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
        emit.verified({ ticket: response.ticket, expiresIn: response.expiresIn });
        return;
      }

      challenge.value = response;
      expiresIn.value = response.expiresIn;
      status.value = 'ready';
      // Telemetry starts fresh for the new attempt; bumping `attemptKey`
      // remounts the interaction component (clearing old markers/angles).
      telemetry.reset();
      attemptKey.value += 1;
      countdown.start(response.expiresIn);
      emit.loaded({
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
   * `verifying` and snapshot telemetry (`off` sends the protocol-valid empty
   * envelope without starting the clock). PASS → success + `verified`; failures
   * clear the answer, remount the interaction and use the shared failure
   * handler. Stale/cancelled responses are ignored.
   */
  async function onInteractionSubmit(submitted: CaptchaAnswer): Promise<void> {
    if (status.value !== 'ready' || !challenge.value) return;

    const activeChallenge = challenge.value;
    const myEpoch = epoch.value;
    const cleanAnswer = serializeAnswer(submitted);
    countdown.stop();
    autoRetryPending.value = false;
    status.value = 'verifying';
    answer.value = cleanAnswer;

    const request: VerifyRequest = {
      apiVersion: API_VERSION,
      challengeId: activeChallenge.challengeId,
      answer: cleanAnswer,
      telemetry: telemetry.snapshot(),
    };

    verifyController?.abort();
    const controller = new AbortController();
    verifyController = controller;

    try {
      const raw = await requestVerify(props.apiBase, request, {
        headers: props.headers,
        signal: controller.signal,
        timeoutMs: requestTimeoutMs.value,
      });
      // A refresh/retry/config change during verification makes this response stale.
      if (myEpoch !== epoch.value) return;
      verifyController = null;

      const response = parseVerifyResponse(raw);
      ticket.value = response.ticket;
      expiresIn.value = response.expiresIn;
      secondsRemaining.value = null;
      status.value = 'success';
      emit.verified({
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

  /**
   * Show the modal: remember focus, lock scroll, focus the card next tick and
   * load from idle/error/blocked. Existing ready/verifying challenges are kept.
   */
  function open(): void {
    if (props.mode !== 'modal' || modalOpen.value) return;
    modalOpen.value = true;
    modalFocus.activate();
    void nextTick(() => modalFocus.focusCard());
    if (status.value === 'idle' || status.value === 'error' || status.value === 'blocked') {
      void loadChallenge();
    }
  }

  /**
   * Hide the modal: ignore while verifying; unlock scroll, cancel retry, abort an
   * in-flight load back to idle, emit `closed`, restore focus on the next tick.
   */
  function close(): void {
    if (props.mode !== 'modal' || !modalOpen.value || status.value === 'verifying') return;
    modalOpen.value = false;
    modalFocus.deactivate();
    clearAutoRetry();
    autoRetryPending.value = false;

    if (status.value === 'loading') {
      epoch.value += 1;
      loadController?.abort();
      loadController = null;
      challenge.value = null;
      errorState.value = null;
      telemetry.reset();
      attemptKey.value += 1;
      status.value = 'idle';
    }

    emit.closed();
  }

  function onBackdropClick(): void {
    if (props.mode === 'modal') close();
  }

  /**
   * Escape closes an open modal unless verifying; Tab traps focus inside the card.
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
    modalFocus.trapTab(event);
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
    countdown.reset();
    telemetry.reset();
    attemptKey.value += 1;

    if (props.autoLoad || (props.mode === 'modal' && modalOpen.value)) {
      void loadChallenge();
    } else {
      status.value = 'idle';
    }
  }

  /** Switching to inline force-closes an open modal and releases its scroll lock. */
  function handleModeChange(): void {
    if (props.mode === 'inline' && modalOpen.value) {
      modalOpen.value = false;
      modalFocus.deactivate();
    }
  }

  /** Called from `onMounted`; `mounted` must be true before the async load begins. */
  function mount(): void {
    mounted = true;
    if (props.autoLoad) void loadChallenge();
  }

  /** Abort requests, clear timers, hide modal and release scroll. */
  function unmount(): void {
    mounted = false;
    epoch.value += 1;
    loadController?.abort();
    verifyController?.abort();
    loadController = null;
    verifyController = null;
    clearTimers();
    if (modalOpen.value) modalOpen.value = false;
    modalFocus.deactivate({ restoreFocus: false });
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

  return {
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
    handleInteract: telemetry.handleInteract,
    handlePointerSample: telemetry.handlePointerSample,
    handleClickSample: telemetry.handleClickSample,
    handleConfigChange,
    handleModeChange,
    mount,
    unmount,
    getState,
    getTicket,
  };
}
