/**
 * Per-attempt behavioural telemetry buffer.
 *
 * Owns the monotonic interaction clock, the pointer/click sample buffers and
 * the verify payload assembly. `telemetryLevel: 'off'` is enforced here: no
 * sample is buffered, no clock is started, and `snapshot()` returns the
 * protocol-valid empty envelope with `privacyMode: 'off'` (via
 * `buildVerifyTelemetry`). `full`/`minimal` never add `privacyMode`.
 */
import { computed, type ComputedRef } from 'vue';
import { buildVerifyTelemetry, monotonicNow, normalizeTelemetryLevel } from '../telemetry';
import type {
  ClickSample,
  RelativePoint,
  Telemetry,
  TelemetryLevel,
  TrackClick,
  TrackPoint,
} from '../types';
import { clamp01 } from '../utils';

export interface BehaviorTelemetryOptions {
  /** Effective telemetry profile; read on every call so runtime prop changes apply. */
  level: () => TelemetryLevel;
  /** Normalized active locale copied onto the verify telemetry envelope. */
  locale: () => string;
  /** Injectable monotonic clock for deterministic tests. */
  now?: () => number;
}

export interface BehaviorTelemetryController {
  /** True unless telemetry is explicitly `off`. */
  active: ComputedRef<boolean>;
  /** Start the interaction clock once (no-op when `off`). */
  ensureInteractionStart: () => void;
  handleInteract: () => void;
  handlePointerSample: (point: RelativePoint) => void;
  handleClickSample: (sample: ClickSample) => void;
  /** Drop the start timestamp and both sample buffers. */
  reset: () => void;
  /** Build the verify telemetry payload for the current profile. */
  snapshot: () => Telemetry;
}

export function useBehaviorTelemetry(
  options: BehaviorTelemetryOptions,
): BehaviorTelemetryController {
  const now = options.now ?? monotonicNow;
  const currentLevel = (): TelemetryLevel => normalizeTelemetryLevel(options.level());
  const isActive = (): boolean => currentLevel() !== 'off';
  const active = computed(isActive);

  let interactionStartedAt: number | null = null;
  let pointerTrack: TrackPoint[] = [];
  let clickTrack: TrackClick[] = [];

  /** Latch the interaction start on the first real interaction, never on load. */
  function ensureInteractionStart(): void {
    if (!isActive()) return;
    if (interactionStartedAt === null) interactionStartedAt = now();
  }

  function elapsedNow(): number {
    return interactionStartedAt === null
      ? 0
      : Math.max(0, Math.round(now() - interactionStartedAt));
  }

  function handleInteract(): void {
    if (!isActive()) return;
    ensureInteractionStart();
  }

  /** Clamp pointer samples to 0..1 and stamp elapsed ms since the first interaction. */
  function handlePointerSample(point: RelativePoint): void {
    if (!isActive()) return;
    ensureInteractionStart();
    pointerTrack.push({ x: clamp01(point.x), y: clamp01(point.y), t: elapsedNow() });
  }

  /** Store clicks with a one-based attempt index; invalid `n` falls back to list length + 1. */
  function handleClickSample(sample: ClickSample): void {
    if (!isActive()) return;
    ensureInteractionStart();
    clickTrack.push({
      x: clamp01(sample.x),
      y: clamp01(sample.y),
      t: elapsedNow(),
      n: Number.isFinite(sample.n) ? Math.max(1, Math.round(sample.n)) : clickTrack.length + 1,
    });
  }

  function reset(): void {
    interactionStartedAt = null;
    pointerTrack = [];
    clickTrack = [];
  }

  function snapshot(): Telemetry {
    const level = currentLevel();
    const isActive = level !== 'off';
    // A submission that beat the child's `interact` emit still gets a duration.
    if (isActive) ensureInteractionStart();
    return buildVerifyTelemetry({
      level,
      startTime: isActive ? interactionStartedAt : null,
      pointer: isActive ? pointerTrack : [],
      clicks: isActive ? clickTrack : [],
      locale: options.locale(),
      // In `off` mode the clock is never read, even though the builder ignores it.
      endTime: isActive ? now() : undefined,
    });
  }

  return {
    active,
    ensureInteractionStart,
    handleInteract,
    handlePointerSample,
    handleClickSample,
    reset,
    snapshot,
  };
}
