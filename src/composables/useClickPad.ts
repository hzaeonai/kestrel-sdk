/**
 * Shared pick state for the single-click, ordered sequence-pick and pair-pick
 * interactions.
 *
 * One controller owns the marker list, pointer mapping, the keyboard reticle,
 * the 180/160 ms paint delay (or synchronous submit when `submitDelayMs` is 0),
 * one-based telemetry click indices and timer cleanup. Each component keeps
 * its own visuals, labels and answer shape via `buildSubmit`.
 */
import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { ClickSample, NormalizedPoint, RelativePoint } from '../types';
import { clamp01, roundNormalized, toRelativePoint } from '../utils';

/** One numbered marker in pick order (coordinates are clamped 0..1). */
export interface ClickMarker {
  id: number;
  order: number;
  x: number;
  y: number;
}

export interface UseClickPadOptions<TAnswer> {
  /** Whether the parent has locked the stage (loading/verifying/disabled). */
  disabled: () => boolean;
  /** Canvas element whose rect maps pointer coordinates. */
  canvasEl: Ref<HTMLElement | null>;
  /** Marker count that completes the attempt. */
  maxSelections: () => number;
  /** Paint delay before `onSubmit`; 0 submits synchronously (sequence-click). */
  submitDelayMs: number;
  /** Single-pick variant replaces its marker instead of appending. */
  replaceOnPick?: boolean;
  /**
   * `attempt` keeps one-based indices across clears (sequence/pair); `single`
   * always reports `n: 1` like the original single-pick component.
   */
  clickIndexMode?: 'attempt' | 'single';
  /** Build the typed answer for the selected points (0..10000 integers). */
  buildSubmit: (points: NormalizedPoint[]) => TAnswer;
  onInteract: () => void;
  onPointerSample: (point: RelativePoint) => void;
  onClickSample: (sample: ClickSample) => void;
  onSubmit: (answer: TAnswer) => void;
}

export interface ClickPadController {
  markers: Ref<ClickMarker[]>;
  keyboardActive: Ref<boolean>;
  keyboardCursor: Ref<RelativePoint>;
  locked: ComputedRef<boolean>;
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onClick: (event: MouseEvent) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  clearMarkers: () => void;
}

export function useClickPad<TAnswer>(options: UseClickPadOptions<TAnswer>): ClickPadController {
  const { canvasEl } = options;

  const markers = ref<ClickMarker[]>([]);
  // `pending` locks the board from the completing pick until the parent takes over.
  const pending = ref(false);
  // The keyboard reticle only appears after the first arrow press.
  const keyboardActive = ref(false);
  const keyboardCursor = ref<RelativePoint>({ x: 0.5, y: 0.5 });

  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let markerId = 0;
  // Attempt-wide click index; clearMarkers neither resets nor emits samples.
  let clickCount = 0;

  const locked = computed(() => options.disabled() || pending.value);

  function emitPointer(clientX: number, clientY: number): void {
    const rect = canvasEl.value?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    options.onPointerSample(toRelativePoint(clientX, clientY, rect));
  }

  function submit(points: NormalizedPoint[]): void {
    options.onSubmit(options.buildSubmit(points));
  }

  /**
   * Record one pick at a clamped relative position, emit telemetry and either
   * submit immediately or after the configured paint delay. Completing picks
   * lock the board immediately so a second click cannot schedule twice.
   */
  function placePoint(relativeX: number, relativeY: number): void {
    if (locked.value) return;
    const x = clamp01(relativeX);
    const y = clamp01(relativeY);
    options.onInteract();
    let clickIndex: number;
    if (options.clickIndexMode === 'single') {
      clickIndex = 1;
    } else {
      clickCount += 1;
      clickIndex = clickCount;
    }
    markerId += 1;
    const marker: ClickMarker = {
      id: markerId,
      order: options.replaceOnPick ? 1 : markers.value.length + 1,
      x,
      y,
    };
    markers.value = options.replaceOnPick ? [marker] : [...markers.value, marker];
    options.onClickSample({ x, y, n: clickIndex });

    if (markers.value.length < options.maxSelections()) return;
    pending.value = true;
    const points = markers.value.map((item) => ({
      x: roundNormalized(item.x),
      y: roundNormalized(item.y),
    }));
    if (options.submitDelayMs > 0) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        submit(points);
      }, options.submitDelayMs);
    } else {
      submit(points);
    }
  }

  function clearMarkers(): void {
    if (locked.value || markers.value.length === 0) return;
    options.onInteract();
    markers.value = [];
  }

  /** Pointer presses only record telemetry; selection happens on click, so drags add no markers. */
  function onPointerDown(event: PointerEvent): void {
    if (locked.value || event.button !== 0 || !event.isPrimary) return;
    options.onInteract();
    emitPointer(event.clientX, event.clientY);
  }

  function onPointerMove(event: PointerEvent): void {
    if (locked.value) return;
    emitPointer(event.clientX, event.clientY);
  }

  /** Map viewport pixels to canvas-relative 0..1 before placing a marker. */
  function onClick(event: MouseEvent): void {
    if (locked.value) return;
    const rect = canvasEl.value?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    emitPointer(event.clientX, event.clientY);
    const point = toRelativePoint(event.clientX, event.clientY, rect);
    placePoint(point.x, point.y);
  }

  /** Arrows move the target by 0.02 (0.05 with Shift) within 0..1; Enter/Space places a marker. */
  function onKeyDown(event: KeyboardEvent): void {
    if (locked.value) return;
    const step = event.shiftKey ? 0.05 : 0.02;
    let handled = true;

    switch (event.key) {
      case 'ArrowLeft':
        keyboardCursor.value = {
          ...keyboardCursor.value,
          x: clamp01(keyboardCursor.value.x - step),
        };
        break;
      case 'ArrowRight':
        keyboardCursor.value = {
          ...keyboardCursor.value,
          x: clamp01(keyboardCursor.value.x + step),
        };
        break;
      case 'ArrowUp':
        keyboardCursor.value = {
          ...keyboardCursor.value,
          y: clamp01(keyboardCursor.value.y - step),
        };
        break;
      case 'ArrowDown':
        keyboardCursor.value = {
          ...keyboardCursor.value,
          y: clamp01(keyboardCursor.value.y + step),
        };
        break;
      case 'Enter':
      case ' ':
        keyboardActive.value = true;
        placePoint(keyboardCursor.value.x, keyboardCursor.value.y);
        break;
      default:
        handled = false;
        break;
    }

    if (handled) {
      // Movement starts duration telemetry; submit already starts it inside `placePoint`.
      if (event.key !== 'Enter' && event.key !== ' ') {
        keyboardActive.value = true;
        options.onInteract();
      }
      event.preventDefault();
    }
  }

  // A parent lock during the paint delay cancels the timer and clears the markers.
  watch(
    () => options.disabled(),
    (disabled) => {
      if (disabled && pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
        pending.value = false;
        markers.value = [];
      }
    },
  );

  onBeforeUnmount(() => {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  });

  return {
    markers,
    keyboardActive,
    keyboardCursor,
    locked,
    onPointerDown,
    onPointerMove,
    onClick,
    onKeyDown,
    clearMarkers,
  };
}
