import type { NormalizedPoint, RelativePoint } from './types';

/** Geometry needed to map client coordinates; plain objects are accepted in tests. */
export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Clamp a numeric value into [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Clamp to the unit interval. Non-finite input is treated as zero so that a
 * malformed pointer event can never produce NaN coordinates.
 */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return value === Infinity ? 1 : 0;
  }
  return Math.min(1, Math.max(0, value));
}

/** Convert a 0..1 progress/relative value into a rounded 0..10000 integer. */
export function roundNormalized(progress: number): number {
  return Math.round(clamp01(progress) * 10000);
}

/** Convert a viewport coordinate into a 0..10000 point relative to `rect`. */
export function toNormalizedPoint(
  clientX: number,
  clientY: number,
  rect: RectLike,
): NormalizedPoint {
  const relative = toRelativePoint(clientX, clientY, rect);
  return {
    x: roundNormalized(relative.x),
    y: roundNormalized(relative.y),
  };
}

/** Convert a viewport coordinate into a clamped 0..1 point relative to `rect`. */
export function toRelativePoint(clientX: number, clientY: number, rect: RectLike): RelativePoint {
  const width = Number.isFinite(rect.width) && rect.width > 0 ? rect.width : 0;
  const height = Number.isFinite(rect.height) && rect.height > 0 ? rect.height : 0;
  const x = width > 0 ? clamp01((clientX - rect.left) / width) : 0;
  const y = height > 0 ? clamp01((clientY - rect.top) / height) : 0;
  return { x, y };
}

/** Minimal activation info needed to derive a click-sample coordinate. */
export interface ClickSampleEventLike {
  /** `MouseEvent.detail`: 0 for keyboard/screen-reader/programmatic activation. */
  detail?: number;
  clientX?: number;
  clientY?: number;
}

/**
 * Resolve one click sample relative to the current challenge root (`0..1`,
 * clamped). Pointer clicks use the event viewport coordinates. Keyboard
 * Enter/Space (and screen-reader/programmatic) activation arrives as a click
 * with `detail === 0` and synthetic `0,0` coordinates, so it uses the centre
 * of the activated key/button instead when both rectangles are measurable.
 * Missing/zero-sized layout information falls back to the root centre; no
 * extra samples are invented.
 */
export function resolveClickSamplePoint(
  event: ClickSampleEventLike,
  rootRect: RectLike | null | undefined,
  targetRect?: RectLike | null,
): RelativePoint {
  const root =
    rootRect &&
    Number.isFinite(rootRect.width) &&
    Number.isFinite(rootRect.height) &&
    rootRect.width > 0 &&
    rootRect.height > 0
      ? rootRect
      : null;
  const keyboard = (event.detail ?? 0) === 0;

  if (keyboard) {
    if (
      root &&
      targetRect &&
      Number.isFinite(targetRect.width) &&
      Number.isFinite(targetRect.height) &&
      targetRect.width > 0 &&
      targetRect.height > 0
    ) {
      return toRelativePoint(
        targetRect.left + targetRect.width / 2,
        targetRect.top + targetRect.height / 2,
        root,
      );
    }
    return { x: 0.5, y: 0.5 };
  }

  if (!root) return { x: 0.5, y: 0.5 };
  return toRelativePoint(event.clientX ?? 0, event.clientY ?? 0, root);
}

/** Slide progress in [0,1] → answer.x in [0,10000]; shared by drags and keyboard steps. */
export function slideProgressToNormalized(progress: number): number {
  return roundNormalized(progress);
}

/** Wrap an angle in degrees into [0, 360). Non-finite input becomes 0. */
export function normalizeAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  const wrapped = ((angle % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

/**
 * Shortest signed turn from `from` to `to`, in [-180, 180). Used while
 * dragging so crossing the atan2 +/-180 seam never jumps the disc.
 */
export function shortestAngleDelta(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return delta === 0 ? 0 : delta;
}

/**
 * Screen-space angle of a pointer around a centre, in [0, 360) degrees.
 * Because the y axis points down, positive values turn clockwise, matching
 * CSS `rotate()` and the answer convention.
 */
export function pointerAngle(
  centerX: number,
  centerY: number,
  clientX: number,
  clientY: number,
): number {
  const degrees = (Math.atan2(clientY - centerY, clientX - centerX) * 180) / Math.PI;
  return normalizeAngle(degrees);
}

/** Integer clockwise rotation submitted to the server: 0..359. */
export function rotateAnswerAngle(angle: number): number {
  const rounded = Math.round(normalizeAngle(angle));
  return rounded >= 360 ? 0 : rounded;
}

/**
 * Down-sample a track to at most `maxPoints` samples, keeping the first and
 * last samples. The input array and its items are never mutated.
 */
export function sampleTrack<T>(points: readonly T[], maxPoints = 256): T[] {
  if (points.length === 0) return [];
  if (!Number.isFinite(maxPoints) || maxPoints <= 0) return [];

  const limit = Math.floor(maxPoints);
  if (limit === 1) return [points[0]];
  if (points.length <= limit) return points.slice();

  const sampled: T[] = [];
  for (let i = 0; i < limit; i += 1) {
    const index = Math.round((i * (points.length - 1)) / (limit - 1));
    if (
      sampled.length === 0 ||
      index !== Math.round(((i - 1) * (points.length - 1)) / (limit - 1))
    ) {
      sampled.push(points[index]);
    }
  }
  return sampled;
}
