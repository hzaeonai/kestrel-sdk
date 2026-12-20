/**
 * Wall-clock TTL countdown for the current ready challenge.
 *
 * The deadline is stored once (`start`) and the remaining whole seconds are
 * derived with `ceil` on a 250 ms poll, so throttled timers cannot make the
 * challenge outlive its server TTL. `onExpire` fires exactly once per start;
 * the session decides whether the challenge is still in a state that may
 * expire (a late tick after verification is ignored there).
 */
import { ref, type Ref } from 'vue';

export interface UseCountdownOptions {
  /** Called when an active countdown reaches zero. */
  onExpire: () => void;
  /** Injectable wall clock for deterministic tests. */
  now?: () => number;
  /** Poll interval in milliseconds; defaults to 250. */
  intervalMs?: number;
}

export interface CountdownController {
  /** TTL in seconds reported for the current challenge or ticket. */
  expiresIn: Ref<number | null>;
  /** Whole seconds left for a ready challenge, or null outside the countdown. */
  secondsRemaining: Ref<number | null>;
  /** Begin (or restart) a countdown. */
  start: (seconds: number) => void;
  /** Stop polling without clearing the exposed values. */
  stop: () => void;
  /** Stop polling and clear both exposed values. */
  reset: () => void;
}

export function useCountdown(options: UseCountdownOptions): CountdownController {
  const now = options.now ?? Date.now;
  const intervalMs = options.intervalMs ?? 250;
  const expiresIn = ref<number | null>(null);
  const secondsRemaining = ref<number | null>(null);

  let interval: ReturnType<typeof setInterval> | null = null;
  let expiresAt = 0;

  function stop(): void {
    if (interval !== null) {
      clearInterval(interval);
      interval = null;
    }
  }

  function tick(): void {
    const remaining = Math.max(0, Math.ceil((expiresAt - now()) / 1000));
    if (remaining !== secondsRemaining.value) secondsRemaining.value = remaining;
    if (remaining <= 0) {
      stop();
      options.onExpire();
    }
  }

  function start(seconds: number): void {
    stop();
    expiresIn.value = seconds;
    expiresAt = now() + Math.max(1, seconds) * 1000;
    secondsRemaining.value = Math.max(0, Math.ceil(seconds));
    interval = setInterval(tick, intervalMs);
  }

  function reset(): void {
    stop();
    expiresIn.value = null;
    secondsRemaining.value = null;
  }

  return { expiresIn, secondsRemaining, start, stop, reset };
}
