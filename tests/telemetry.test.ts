import { describe, expect, it, vi } from 'vitest';
import {
  buildVerifyTelemetry,
  buildTelemetry,
  collectSignals,
  isTelemetryLevel,
  MAX_TRACK_CLICKS,
  MAX_TRACK_POINTS,
  normalizeTelemetryLevel,
  TELEMETRY_LEVELS,
} from '../src/telemetry';
import { serializeAnswer } from '../src/protocol';
import type { ClientSignals, TrackClick, TrackPoint, VerifyRequest } from '../src/types';

describe('buildTelemetry', () => {
  const signals: ClientSignals = {
    webdriver: false,
    language: 'zh-CN',
    timezone: 'Asia/Shanghai',
  };
  const pointer: TrackPoint[] = Array.from({ length: 500 }, (_, index) => ({
    x: index / 500,
    y: 0.5,
    t: index * 8,
  }));
  const clicks: TrackClick[] = [{ x: 0.5, y: 0.5, t: 240, n: 1 }];

  it('builds a track.v1 payload with duration, sampled pointer and clicks', () => {
    const telemetry = buildTelemetry({
      startTime: 1000,
      endTime: 2234.4,
      pointer,
      clicks,
      signals,
      locale: 'zh-CN',
    });

    expect(telemetry.schema).toBe('track.v1');
    expect(telemetry.durationMs).toBe(1234);
    expect(telemetry.locale).toBe('zh-CN');
    expect(telemetry.signals).toBe(signals);
    expect(telemetry.pointer.length).toBeLessThanOrEqual(MAX_TRACK_POINTS);
    expect(telemetry.pointer[0]).toEqual(pointer[0]);
    expect(telemetry.pointer[telemetry.pointer.length - 1]).toEqual(pointer[pointer.length - 1]);
    expect(telemetry.clicks).toEqual(clicks);
    expect(telemetry.clicks).not.toBe(clicks);
  });

  it('uses zero duration when no interaction has started', () => {
    const telemetry = buildTelemetry({
      startTime: null,
      endTime: 9000,
      pointer: [],
      clicks: [],
      signals,
      locale: 'en-US',
    });
    expect(telemetry.durationMs).toBe(0);
    expect(telemetry.pointer).toEqual([]);
    expect(telemetry.clicks).toEqual([]);
    expect(telemetry.locale).toBe('en-US');
  });

  it('never reports negative duration if clocks are supplied out of order', () => {
    const telemetry = buildTelemetry({
      startTime: 500,
      endTime: 100,
      pointer: [],
      clicks: [],
      signals,
      locale: 'zh-CN',
    });
    expect(telemetry.durationMs).toBe(0);
  });

  it('caps clicks to the server limit of 32 entries, keeping the latest ones', () => {
    const manyClicks: TrackClick[] = Array.from({ length: 40 }, (_, index) => ({
      x: 0.5,
      y: 0.5,
      t: index * 10,
      n: index + 1,
    }));
    const telemetry = buildTelemetry({
      startTime: 0,
      endTime: 100,
      pointer: [],
      clicks: manyClicks,
      signals,
      locale: 'zh-CN',
    });
    expect(MAX_TRACK_CLICKS).toBe(32);
    expect(telemetry.clicks).toHaveLength(32);
    expect(telemetry.clicks[0]).toEqual(manyClicks[8]);
    expect(telemetry.clicks[31]).toEqual(manyClicks[39]);
  });
});

describe('collectSignals', () => {
  it('returns only the minimal privacy-reduced fields in minimal mode', () => {
    const signals = collectSignals('minimal');
    expect(Object.keys(signals).sort()).toEqual(['language', 'timezone', 'webdriver']);
    expect(typeof signals.webdriver).toBe('boolean');
    expect(typeof signals.language).toBe('string');
    expect((signals.timezone ?? '').length).toBeGreaterThan(0);
  });

  it('includes non-invasive environment fields in full mode', () => {
    const signals = collectSignals('full');
    expect(typeof signals.webdriver).toBe('boolean');
    expect(Array.isArray(signals.languages)).toBe(true);
    expect(typeof signals.language).toBe('string');
    expect(typeof signals.timezone).toBe('string');
    expect(typeof signals.platform).toBe('string');
  });

  it('reports only fixed automation hint names when browser helpers are present', () => {
    vi.stubGlobal('window', {
      __playwright__binding__: () => 'secret-page-value',
      __webdriver_evaluate: () => 'x',
      cdc_adoQpoasnfa76pfcZLmcfl_Array: [],
    });
    try {
      const signals = collectSignals('full');
      expect(signals.automationHints).toEqual([
        'playwright',
        'webdriver-globals',
        'chromedriver-globals',
      ]);
      const minimal = collectSignals('minimal');
      expect(minimal.automationHints).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('exposes off in the telemetry level registry and never downgrades an explicit off', () => {
    expect(TELEMETRY_LEVELS).toEqual(['full', 'minimal', 'off']);
    for (const level of TELEMETRY_LEVELS) expect(isTelemetryLevel(level)).toBe(true);
    expect(isTelemetryLevel('OFF')).toBe(false);
    expect(normalizeTelemetryLevel('off')).toBe('off');
    expect(normalizeTelemetryLevel('minimal')).toBe('minimal');
    expect(normalizeTelemetryLevel(undefined)).toBe('full');
    expect(normalizeTelemetryLevel('bogus')).toBe('full');
  });

  it('returns an empty object in off mode without reading environment or automation hints', () => {
    const names = ['navigator', 'window', 'screen'] as const;
    const descriptors = new Map<string, PropertyDescriptor | undefined>();
    for (const name of names) {
      descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw new Error(`${name} must not be read in off telemetry`);
        },
      });
    }
    try {
      expect(collectSignals('off')).toEqual({});
      expect(Object.keys(collectSignals('off'))).toEqual([]);
    } finally {
      for (const [name, descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }

    // Even with automation helpers present, off sends no hint list.
    vi.stubGlobal('window', {
      __playwright__binding__: () => 'secret-page-value',
      __webdriver_evaluate: () => 'x',
      cdc_adoQpoasnfa76pfcZLmcfl_Array: [],
    });
    try {
      const off = collectSignals('off');
      expect(off).toEqual({});
      expect(off.automationHints).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('telemetry for the new interactions', () => {
  const signals: ClientSignals = {
    webdriver: false,
    language: 'zh-CN',
    timezone: 'Asia/Shanghai',
  };

  it('down-samples a long rotate drag while keeping the first and last samples', () => {
    const pointer: TrackPoint[] = Array.from({ length: 400 }, (_, index) => ({
      x: 0.5 + 0.22 * Math.cos(index / 30),
      y: 0.5 + 0.3 * Math.sin(index / 30),
      t: index * 4,
    }));
    const telemetry = buildTelemetry({
      startTime: 100,
      endTime: 1700,
      pointer,
      clicks: [],
      signals,
      locale: 'zh-CN',
    });
    expect(telemetry.durationMs).toBe(1600);
    expect(telemetry.pointer.length).toBeLessThanOrEqual(MAX_TRACK_POINTS);
    expect(telemetry.pointer[0]).toEqual(pointer[0]);
    expect(telemetry.pointer[telemetry.pointer.length - 1]).toEqual(pointer[399]);
    expect(telemetry.clicks).toEqual([]);
  });

  it('records both pair-click samples with one-based click indices', () => {
    const clicks: TrackClick[] = [
      { x: 0.25, y: 0.3, t: 0, n: 1 },
      { x: 0.72, y: 0.64, t: 160, n: 2 },
    ];
    const telemetry = buildTelemetry({
      startTime: 1000,
      endTime: 1160,
      pointer: [
        { x: 0.25, y: 0.3, t: 0 },
        { x: 0.72, y: 0.64, t: 160 },
      ],
      clicks,
      signals,
      locale: 'en-US',
    });
    expect(telemetry.clicks).toHaveLength(2);
    expect(telemetry.clicks[1]).toEqual(clicks[1]);
    expect(telemetry.clicks[1]).not.toBe(clicks[1]);
    expect(telemetry.durationMs).toBe(160);
  });

  it('records number-pad pointer and click samples before submission', () => {
    const pointer: TrackPoint[] = [
      { x: 0.25, y: 0.6, t: 0 },
      { x: 0.5, y: 0.75, t: 12 },
    ];
    const clicks: TrackClick[] = [{ x: 0.5, y: 0.75, t: 18, n: 1 }];
    const telemetry = buildTelemetry({
      startTime: 500,
      endTime: 530,
      pointer,
      clicks,
      signals,
      locale: 'zh-CN',
    });
    expect(telemetry.schema).toBe('track.v1');
    expect(telemetry.durationMs).toBe(30);
    expect(telemetry.pointer).toEqual(pointer);
    expect(telemetry.clicks).toEqual(clicks);
    expect(telemetry.clicks[0].n).toBe(1);
  });

  it('reports a positive duration for an immediate keyboard-triggered submission', () => {
    const telemetry = buildTelemetry({
      startTime: 1000,
      endTime: 1000,
      pointer: [],
      clicks: [{ x: 0.5, y: 0.5, t: 0, n: 1 }],
      signals,
      locale: 'zh-CN',
    });
    expect(telemetry.durationMs).toBe(1);
    expect(telemetry.clicks).toHaveLength(1);
  });

  it('forces empty samples, zero duration and empty signals when level is off', () => {
    const fullSignals = collectSignals('full');
    const telemetry = buildTelemetry({
      level: 'off',
      startTime: 100,
      endTime: 900,
      pointer: [{ x: 0.5, y: 0.5, t: 0 }],
      clicks: [{ x: 0.5, y: 0.5, t: 10, n: 1 }],
      signals: fullSignals,
      locale: 'en-US',
    });
    expect(telemetry).toEqual({
      schema: 'track.v1',
      privacyMode: 'off',
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: {},
      locale: 'en-US',
    });
    expect(telemetry.privacyMode).toBe('off');
  });

  it('keeps full/minimal verify telemetry behaviour while off never reads the environment', () => {
    const pointer: TrackPoint[] = [{ x: 0.1, y: 0.2, t: 0 }];
    const clicks: TrackClick[] = [{ x: 0.3, y: 0.4, t: 50, n: 1 }];
    const full = buildVerifyTelemetry({
      level: 'full',
      startTime: 100,
      endTime: 260,
      pointer,
      clicks,
      locale: 'zh-CN',
    });
    expect(full.durationMs).toBe(160);
    expect(full.pointer).toEqual(pointer);
    expect(full.clicks).toEqual(clicks);
    expect(typeof full.signals.webdriver).toBe('boolean');
    expect('privacyMode' in full).toBe(false);

    const minimal = buildVerifyTelemetry({
      level: 'minimal',
      startTime: 100,
      endTime: 260,
      pointer,
      clicks,
      locale: 'zh-CN',
    });
    expect(minimal.durationMs).toBe(160);
    expect(minimal.pointer).toEqual(pointer);
    expect(minimal.clicks).toEqual(clicks);
    expect(Object.keys(minimal.signals).sort()).toEqual(['language', 'timezone', 'webdriver']);
    expect(minimal.signals.automationHints).toBeUndefined();
    expect('privacyMode' in minimal).toBe(false);

    const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      get() {
        throw new Error('navigator must not be read in off telemetry');
      },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      get() {
        throw new Error('window must not be read in off telemetry');
      },
    });
    try {
      const off = buildVerifyTelemetry({
        level: 'off',
        startTime: 100,
        endTime: 260,
        pointer,
        clicks,
        locale: 'zh-CN',
      });
      expect(off).toEqual({
        schema: 'track.v1',
        privacyMode: 'off',
        durationMs: 0,
        pointer: [],
        clicks: [],
        signals: {},
        locale: 'zh-CN',
      });
      expect(off.privacyMode).toBe('off');
    } finally {
      if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
      if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('never adds privacyMode for full/minimal payloads and keeps it readonly off-only', () => {
    const full = buildTelemetry({
      startTime: 0,
      endTime: 120,
      pointer: [],
      clicks: [],
      signals: { webdriver: false, language: 'zh-CN', timezone: 'UTC' },
      locale: 'zh-CN',
    });
    expect('privacyMode' in full).toBe(false);
    expect(full.privacyMode).toBeUndefined();

    const minimal = buildTelemetry({
      level: 'minimal',
      startTime: 0,
      endTime: 120,
      pointer: [],
      clicks: [],
      signals: { webdriver: false, language: 'zh-CN', timezone: 'UTC' },
      locale: 'zh-CN',
    });
    expect('privacyMode' in minimal).toBe(false);
    expect(minimal.privacyMode).toBeUndefined();
  });

  it('serialises rotate and number answers beside track.v1 telemetry', () => {
    const telemetry = buildTelemetry({
      startTime: 0,
      endTime: 240,
      pointer: [{ x: 0.5, y: 0.5, t: 0 }],
      clicks: [],
      signals,
      locale: 'zh-CN',
    });
    const rotate: VerifyRequest = {
      apiVersion: '1.0',
      challengeId: 'ch_rotate',
      answer: serializeAnswer({ kind: 'rotate', angle: 135 }),
      telemetry,
    };
    const number: VerifyRequest = {
      apiVersion: '1.0',
      challengeId: 'ch_count',
      answer: serializeAnswer({ kind: 'number', value: 4 }),
      telemetry,
    };
    const wireRotate = JSON.parse(JSON.stringify(rotate));
    const wireNumber = JSON.parse(JSON.stringify(number));
    expect(wireRotate.answer).toEqual({ kind: 'rotate', angle: 135 });
    expect(wireRotate.telemetry.schema).toBe('track.v1');
    expect(wireNumber.answer).toEqual({ kind: 'number', value: 4 });
    expect(wireNumber.telemetry.pointer).toEqual([{ x: 0.5, y: 0.5, t: 0 }]);
  });
});
