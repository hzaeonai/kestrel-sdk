import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBehaviorTelemetry } from '../src/composables/useBehaviorTelemetry';
import { useCountdown } from '../src/composables/useCountdown';
import type { TelemetryLevel } from '../src/types';

afterEach(() => {
  vi.useRealTimers();
});

describe('useBehaviorTelemetry', () => {
  it('stamps clamped samples against an injectable monotonic clock and builds active telemetry', () => {
    const level: TelemetryLevel = 'full';
    let now = 1000;
    const telemetry = useBehaviorTelemetry({
      level: () => level,
      locale: () => 'en-US',
      now: () => now,
    });
    expect(telemetry.active.value).toBe(true);

    telemetry.handleInteract();
    now = 1200;
    telemetry.handlePointerSample({ x: 1.4, y: -0.2 });
    now = 1350;
    telemetry.handlePointerSample({ x: 0.25, y: 0.75 });
    telemetry.handleClickSample({ x: 0.3, y: 0.6, n: 2 });
    now = 1500;
    const payload = telemetry.snapshot();

    expect(payload.schema).toBe('track.v1');
    expect(payload.locale).toBe('en-US');
    expect(payload.durationMs).toBe(500);
    expect(payload.pointer).toEqual([
      { x: 1, y: 0, t: 200 },
      { x: 0.25, y: 0.75, t: 350 },
    ]);
    expect(payload.clicks).toEqual([{ x: 0.3, y: 0.6, t: 350, n: 2 }]);
    expect('privacyMode' in payload).toBe(false);
    expect(payload.signals).not.toHaveProperty('automationHints');
  });

  it('resets the clock and buffers, and repairs missing click indices', () => {
    const level: TelemetryLevel = 'minimal';
    let now = 5000;
    const telemetry = useBehaviorTelemetry({
      level: () => level,
      locale: () => 'zh-CN',
      now: () => now,
    });
    telemetry.handleClickSample({ x: 0.5, y: 0.5, n: Number.NaN });
    now = 5030;
    telemetry.handleClickSample({ x: 0.5, y: 0.5, n: Number.NaN });
    const payload = telemetry.snapshot();

    expect(payload.durationMs).toBe(30);
    expect(payload.clicks.map((click) => click.n)).toEqual([1, 2]);
    expect(payload.clicks.map((click) => click.t)).toEqual([0, 30]);
    expect(Object.keys(payload.signals).sort()).toEqual(['language', 'timezone', 'webdriver']);
    expect('privacyMode' in payload).toBe(false);

    telemetry.reset();
    now = 6000;
    telemetry.handleInteract();
    expect(telemetry.snapshot().durationMs).toBe(1);
  });

  it('collects nothing and never reads the clock while telemetry is off, even after switching back', () => {
    let level: TelemetryLevel = 'off';
    let now = 7000;
    const reads: number[] = [];
    const telemetry = useBehaviorTelemetry({
      level: () => level,
      locale: () => 'en-US',
      now: () => {
        reads.push(now);
        return now;
      },
    });
    expect(telemetry.active.value).toBe(false);

    telemetry.ensureInteractionStart();
    telemetry.handleInteract();
    telemetry.handlePointerSample({ x: 0.1, y: 0.1 });
    telemetry.handleClickSample({ x: 0.1, y: 0.1, n: 1 });
    now = 9000;
    const off = telemetry.snapshot();

    expect(reads).toEqual([]);
    expect(off).toEqual({
      schema: 'track.v1',
      privacyMode: 'off',
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: {},
      locale: 'en-US',
    });

    // Buffers stayed empty while off: switching the profile back cannot leak samples.
    level = 'full';
    now = 10000;
    const revived = telemetry.snapshot();
    expect('privacyMode' in revived).toBe(false);
    expect(revived.pointer).toEqual([]);
    expect(revived.clicks).toEqual([]);
    expect(revived.durationMs).toBe(1);
    expect(reads).toEqual([10000, 10000]);
  });
});

describe('useCountdown', () => {
  it('derives whole seconds from a fixed deadline, expires once and cleans up its interval', async () => {
    vi.useFakeTimers();
    let now = 10000;
    const onExpire = vi.fn();
    const countdown = useCountdown({ onExpire, now: () => now });

    countdown.start(3);
    expect(countdown.expiresIn.value).toBe(3);
    expect(countdown.secondsRemaining.value).toBe(3);

    now = 10750;
    await vi.advanceTimersByTimeAsync(250);
    expect(countdown.secondsRemaining.value).toBe(3);

    now = 11250;
    await vi.advanceTimersByTimeAsync(500);
    expect(countdown.secondsRemaining.value).toBe(2);

    now = 13000;
    await vi.advanceTimersByTimeAsync(1750);
    expect(countdown.secondsRemaining.value).toBe(0);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    // A new start after expiry works; stop() halts polling without clearing values.
    countdown.start(2);
    now = 13250;
    await vi.advanceTimersByTimeAsync(250);
    expect(countdown.secondsRemaining.value).toBe(2);
    countdown.stop();
    now = 20000;
    await vi.advanceTimersByTimeAsync(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(countdown.secondsRemaining.value).toBe(2);

    countdown.start(2);
    countdown.reset();
    expect(countdown.expiresIn.value).toBeNull();
    expect(countdown.secondsRemaining.value).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('restarting replaces the previous interval so a single deadline fires', async () => {
    vi.useFakeTimers();
    let now = 1000;
    const onExpire = vi.fn();
    const countdown = useCountdown({ onExpire, now: () => now });

    countdown.start(10);
    countdown.start(2);
    expect(countdown.expiresIn.value).toBe(2);
    expect(countdown.secondsRemaining.value).toBe(2);
    expect(vi.getTimerCount()).toBe(1);

    now = 3000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
