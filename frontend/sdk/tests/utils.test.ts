import { describe, expect, it } from 'vitest';
import {
  clamp,
  clamp01,
  normalizeAngle,
  pointerAngle,
  resolveClickSamplePoint,
  rotateAnswerAngle,
  roundNormalized,
  sampleTrack,
  shortestAngleDelta,
  slideProgressToNormalized,
  toNormalizedPoint,
  toRelativePoint,
} from '../src/utils';

describe('clamp helpers', () => {
  it('clamps values into the requested interval', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
  });

  it('clamps progress into [0,1] and tolerates non-finite input', () => {
    expect(clamp01(-0.1)).toBe(0);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.42)).toBe(0.42);
    expect(clamp01(1)).toBe(1);
    expect(clamp01(1.2)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clamp01(Number.NEGATIVE_INFINITY)).toBe(0);
  });
});

describe('normalisation', () => {
  it('rounds a 0..1 progress value into a 0..10000 integer', () => {
    expect(roundNormalized(0)).toBe(0);
    expect(roundNormalized(1)).toBe(10000);
    expect(roundNormalized(0.123456)).toBe(1235);
    expect(roundNormalized(0.5)).toBe(5000);
    expect(roundNormalized(-1)).toBe(0);
    expect(roundNormalized(2)).toBe(10000);
    expect(roundNormalized(Number.NaN)).toBe(0);
  });

  it('maps slide progress to the same normalised answer range', () => {
    expect(slideProgressToNormalized(0)).toBe(0);
    expect(slideProgressToNormalized(0.28)).toBe(2800);
    expect(slideProgressToNormalized(1)).toBe(10000);
    expect(slideProgressToNormalized(1.5)).toBe(10000);
  });

  it('converts viewport coordinates with the DOMRect origin and size', () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };
    expect(toNormalizedPoint(100, 50, rect)).toEqual({ x: 0, y: 0 });
    expect(toNormalizedPoint(200, 100, rect)).toEqual({ x: 5000, y: 5000 });
    expect(toNormalizedPoint(300, 150, rect)).toEqual({ x: 10000, y: 10000 });
  });

  it('clamps coordinates outside the rect', () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };
    expect(toNormalizedPoint(20, -30, rect)).toEqual({ x: 0, y: 0 });
    expect(toNormalizedPoint(900, 900, rect)).toEqual({ x: 10000, y: 10000 });
    expect(toRelativePoint(900, 900, rect)).toEqual({ x: 1, y: 1 });
  });

  it('returns zeros for a zero-sized rect instead of dividing by zero', () => {
    expect(toNormalizedPoint(20, 20, { left: 0, top: 0, width: 0, height: 0 })).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe('sampleTrack', () => {
  const points = Array.from({ length: 1000 }, (_, index) => ({ x: index, t: index * 4 }));

  it('returns an empty array for empty input', () => {
    expect(sampleTrack([])).toEqual([]);
    expect(sampleTrack([], 0)).toEqual([]);
  });

  it('keeps all points when the track is already short enough', () => {
    const short = points.slice(0, 20);
    expect(sampleTrack(short, 256)).toEqual(short);
    expect(sampleTrack(short, 256)).not.toBe(short);
  });

  it('down-samples to the limit while retaining first and last samples', () => {
    const sampled = sampleTrack(points, 256);
    expect(sampled.length).toBeLessThanOrEqual(256);
    expect(sampled[0]).toEqual(points[0]);
    expect(sampled[sampled.length - 1]).toEqual(points[points.length - 1]);
    expect(new Set(sampled.map((point) => point.x)).size).toBe(sampled.length);
  });

  it('handles tiny limits without losing the endpoints when two points fit', () => {
    expect(sampleTrack(points, 2)).toEqual([points[0], points[points.length - 1]]);
    expect(sampleTrack(points, 3)).toEqual([points[0], points[500], points[999]]);
    expect(sampleTrack(points, 1)).toEqual([points[0]]);
    expect(sampleTrack(points, 0)).toEqual([]);
    expect(sampleTrack(points, -4)).toEqual([]);
  });

  it('does not mutate the source track', () => {
    const snapshot = points.map((point) => ({ ...point }));
    sampleTrack(points, 10);
    expect(points).toEqual(snapshot);
  });
});

describe('resolveClickSamplePoint', () => {
  const root = { left: 100, top: 50, width: 200, height: 100 };

  it('normalises pointer clicks against the challenge root rect', () => {
    expect(resolveClickSamplePoint({ detail: 1, clientX: 200, clientY: 100 }, root)).toEqual({
      x: 0.5,
      y: 0.5,
    });
    expect(resolveClickSamplePoint({ detail: 1, clientX: 0, clientY: 0 }, root)).toEqual({
      x: 0,
      y: 0,
    });
    expect(resolveClickSamplePoint({ detail: 1, clientX: 500, clientY: 400 }, root)).toEqual({
      x: 1,
      y: 1,
    });
  });

  it('uses the activated key centre for keyboard/screen-reader clicks (detail 0)', () => {
    // Keyboard activation reports client 0,0; the key centre must be used instead.
    const key = { left: 250, top: 100, width: 50, height: 20 };
    expect(resolveClickSamplePoint({ detail: 0, clientX: 0, clientY: 0 }, root, key)).toEqual({
      x: 0.875,
      y: 0.6,
    });
    // Key centre outside the root clamps to 0..1.
    expect(
      resolveClickSamplePoint({ detail: 0, clientX: 0, clientY: 0 }, root, {
        left: 400,
        top: 200,
        width: 40,
        height: 40,
      }),
    ).toEqual({ x: 1, y: 1 });
  });

  it('falls back to the root centre when layout rectangles are unavailable', () => {
    expect(resolveClickSamplePoint({ detail: 1, clientX: 10, clientY: 10 }, null)).toEqual({
      x: 0.5,
      y: 0.5,
    });
    expect(
      resolveClickSamplePoint(
        { detail: 1, clientX: 10, clientY: 10 },
        { left: 0, top: 0, width: 0, height: 0 },
      ),
    ).toEqual({ x: 0.5, y: 0.5 });
    expect(resolveClickSamplePoint({ detail: 0, clientX: 0, clientY: 0 }, root, null)).toEqual({
      x: 0.5,
      y: 0.5,
    });
    expect(resolveClickSamplePoint({}, root)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('rotation helpers', () => {
  it('wraps any angle into [0, 360)', () => {
    expect(normalizeAngle(0)).toBe(0);
    expect(normalizeAngle(90)).toBe(90);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(730)).toBe(10);
    expect(normalizeAngle(-2)).toBe(358);
    expect(normalizeAngle(-370)).toBe(350);
    expect(normalizeAngle(Number.NaN)).toBe(0);
    expect(normalizeAngle(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('returns the shortest signed turn and crosses the seam without jumping', () => {
    expect(shortestAngleDelta(10, 20)).toBe(10);
    expect(shortestAngleDelta(350, 10)).toBe(20);
    expect(shortestAngleDelta(10, 350)).toBe(-20);
    expect(shortestAngleDelta(0, 180)).toBe(-180);
    expect(shortestAngleDelta(0, -180)).toBe(-180);
    expect(shortestAngleDelta(45, 45)).toBe(0);
    expect(shortestAngleDelta(Number.NaN, 10)).toBe(0);
  });

  it('measures screen-space pointer angles clockwise from the positive x axis', () => {
    expect(pointerAngle(0, 0, 10, 0)).toBe(0);
    expect(pointerAngle(50, 50, 60, 60)).toBe(45);
    // Screen y grows downward, so pointing down is +90 degrees (clockwise).
    expect(pointerAngle(50, 50, 50, 60)).toBe(90);
    expect(pointerAngle(50, 50, 40, 50)).toBe(180);
    expect(pointerAngle(50, 50, 50, 40)).toBe(270);
  });

  it('rounds submitted rotation answers into 0..359 integers', () => {
    expect(rotateAnswerAngle(0)).toBe(0);
    expect(rotateAnswerAngle(44.4)).toBe(44);
    expect(rotateAnswerAngle(44.5)).toBe(45);
    expect(rotateAnswerAngle(359.6)).toBe(0);
    expect(rotateAnswerAngle(360)).toBe(0);
    expect(rotateAnswerAngle(-2)).toBe(358);
    expect(rotateAnswerAngle(Number.NaN)).toBe(0);
  });

  it('accumulates a full drag across the +/-180 degree seam', () => {
    let angle = 0;
    let last = pointerAngle(0, 0, 10, -1);
    for (const [x, y] of [
      [10, 1],
      [0, 10],
      [-10, 1],
      [-10, -1],
      [0, -10],
      [10, -1],
    ] as const) {
      const next = pointerAngle(0, 0, x, y);
      angle = normalizeAngle(angle + shortestAngleDelta(last, next));
      last = next;
    }
    // A complete clockwise sweep ends close to where it began.
    expect(Math.min(angle, 360 - angle)).toBeLessThan(1);
    expect(rotateAnswerAngle(angle)).toBe(0);
  });
});
