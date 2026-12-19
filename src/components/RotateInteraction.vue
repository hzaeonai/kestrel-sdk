<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, RelativePoint, RotateAnswer } from '../types';
import {
  normalizeAngle,
  pointerAngle,
  rotateAnswerAngle,
  shortestAngleDelta,
  toRelativePoint,
} from '../utils';

/**
 * Rotate-to-align interaction for `ROTATE` challenges. `angle` accumulates
 * clockwise degrees around the canvas centre using shortest-angle deltas across
 * the ±180° seam. Release submits `0..359` integer degrees only after moving at
 * least 2°; arrows/Home/Enter/Space mirror the `role="slider"` keyboard model.
 */
const props = withDefaults(
  defineProps<{
    challenge: ChallengeData;
    disabled?: boolean;
    locale?: string;
  }>(),
  {
    disabled: false,
    locale: 'zh-CN',
  },
);

const emit = defineEmits<{
  (event: 'interact'): void;
  (event: 'pointer-sample', point: RelativePoint): void;
  (event: 'submit', answer: RotateAnswer): void;
}>();

interface RotateDrag {
  pointerId: number;
  /** Last pointer angle around the canvas centre, in clockwise degrees. */
  lastAngle: number;
  /** Sum of absolute angular movement for this drag, in degrees. */
  moved: number;
}

/** A click (or a micro-jitter) must not submit; 2 degrees is a deliberate turn. */
const MIN_SUBMIT_DEGREES = 2;
/** Keyboard step: 2° per arrow press, 10° with Shift. */
const KEYBOARD_STEP_DEGREES = 2;
const KEYBOARD_SHIFT_STEP_DEGREES = 10;
const DEFAULT_DIAMETER = 160;

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// `angle` stays in [0, 360); `submitted` prevents a second answer after the first turn.
const angle = ref(0);
const dragging = ref(false);
const submitted = ref(false);
let drag: RotateDrag | null = null;
const hintId = `kst-rotate-hint-${Math.random().toString(36).slice(2, 8)}`;

const canvas = computed(() => props.challenge.canvas);
const aspectRatio = computed(() => `${canvas.value.width} / ${canvas.value.height}`);
// Guard against absent/invalid params so percentage sizing never becomes NaN.
const diameter = computed(() => {
  const raw = Number(props.challenge.params?.diameter ?? DEFAULT_DIAMETER);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_DIAMETER;
});
// The disc diameter is expressed in logical canvas units. The canvas keeps
// its logical aspect ratio, so a percentage width scales with every viewport.
const innerWidth = computed(() => {
  const width = Number.isFinite(canvas.value.width) && canvas.value.width > 0 ? canvas.value.width : 360;
  return (diameter.value / width) * 100;
});
const innerStyle = computed(() => ({
  width: `${innerWidth.value}%`,
  transform: `rotate(${angle.value}deg)`,
}));
const ringStyle = computed(() => ({ width: `${innerWidth.value}%` }));
const isLocked = computed(() => props.disabled || submitted.value);
const ariaValue = computed(() => rotateAnswerAngle(angle.value));
const ariaValueText = computed(() => formatCopy(copy.value.rotateAngle, { angle: ariaValue.value }));
/** Visual readout shown in the neutral pill under the canvas. */
const readoutText = computed(() => formatCopy(copy.value.rotateAngle, { angle: ariaValue.value }));

function canvasRect(): DOMRect | null {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return rect;
}

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasRect();
  if (!rect) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

function pointerDegrees(rect: DOMRect, clientX: number, clientY: number): number {
  return pointerAngle(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2,
    clientX,
    clientY,
  );
}

/** Apply a pointer position to the current drag and return the angle moved. */
function applyPointer(clientX: number, clientY: number): number {
  if (!drag) return 0;
  const rect = canvasRect();
  if (!rect) return 0;
  const next = pointerDegrees(rect, clientX, clientY);
  const delta = shortestAngleDelta(drag.lastAngle, next);
  drag.lastAngle = next;
  if (delta !== 0) {
    drag.moved += Math.abs(delta);
    // Screen-space atan2 grows clockwise (y points down), so adding the delta
    // produces the same clockwise angle that CSS rotate() expects.
    angle.value = normalizeAngle(angle.value + delta);
  }
  return delta;
}

/**
 * Begin a rotation drag (primary pointer only) and focus the canvas so keyboard
 * control continues; capture is best-effort for older embedded webviews.
 */
function onPointerDown(event: PointerEvent): void {
  if (isLocked.value || event.button !== 0 || !event.isPrimary) return;
  const rect = canvasRect();
  if (!rect) return;

  emit('interact');
  emitPointer(event.clientX, event.clientY);
  drag = {
    pointerId: event.pointerId,
    lastAngle: pointerDegrees(rect, event.clientX, event.clientY),
    moved: 0,
  };
  dragging.value = true;
  try {
    canvasEl.value?.setPointerCapture(event.pointerId);
  } catch {
    // Pointer capture can be unavailable in older embedded webviews; the
    // drag still works while the pointer remains over the canvas.
  }
  canvasEl.value?.focus({ preventScroll: true });
  event.preventDefault();
}

function onPointerMove(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId) return;
  emitPointer(event.clientX, event.clientY);
  applyPointer(event.clientX, event.clientY);
  event.preventDefault();
}

function releaseCapture(pointerId: number): void {
  try {
    canvasEl.value?.releasePointerCapture(pointerId);
  } catch {
    // Ignore an already released capture.
  }
}

/**
 * Finish the drag: submit only after >= 2° of movement; smaller turns keep the
 * angle and stay unlocked for another attempt.
 */
function onPointerUp(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId) return;
  emitPointer(event.clientX, event.clientY);
  applyPointer(event.clientX, event.clientY);
  const moved = drag.moved;
  drag = null;
  dragging.value = false;
  releaseCapture(event.pointerId);

  if (isLocked.value) return;
  // A plain click (or an accidental 1 degree jitter) keeps the disc where it
  // is and lets the user try again. The angle is never reset on pointerup.
  if (moved < MIN_SUBMIT_DEGREES) return;
  submitted.value = true;
  emit('submit', { kind: 'rotate', angle: rotateAnswerAngle(angle.value) });
}

/**
 * Abandon the drag (pointercancel, lost capture, parent lock) without changing
 * the accumulated angle.
 */
function cancelDrag(): void {
  drag = null;
  dragging.value = false;
}

function onPointerCancel(event: PointerEvent): void {
  if (drag && drag.pointerId === event.pointerId) cancelDrag();
}

function onLostPointerCapture(): void {
  if (drag) cancelDrag();
}

function submitFromKeyboard(): void {
  if (isLocked.value) return;
  emit('interact');
  submitted.value = true;
  emit('submit', { kind: 'rotate', angle: rotateAnswerAngle(angle.value) });
}

function turnBy(degrees: number): void {
  angle.value = normalizeAngle(angle.value + degrees);
  emit('interact');
}

/** ArrowLeft/Right ±2° (±10° with Shift), Home resets, Enter/Space submits. */
function onKeyDown(event: KeyboardEvent): void {
  if (isLocked.value) return;
  const step = event.shiftKey ? KEYBOARD_SHIFT_STEP_DEGREES : KEYBOARD_STEP_DEGREES;

  switch (event.key) {
    case 'ArrowLeft':
      turnBy(-step);
      event.preventDefault();
      break;
    case 'ArrowRight':
      turnBy(step);
      event.preventDefault();
      break;
    case 'Home':
      angle.value = 0;
      emit('interact');
      event.preventDefault();
      break;
    case 'Enter':
    case ' ':
      submitFromKeyboard();
      event.preventDefault();
      break;
    default:
      break;
  }
}

// If the parent locks the widget mid-drag, abandon the gesture.
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled && drag) cancelDrag();
  },
);

// Defensive reset when the host reuses the component without changing `key`.
watch(
  () => props.challenge.challengeId,
  () => {
    cancelDrag();
    angle.value = 0;
    submitted.value = false;
  },
);
</script>

<template>
  <div class="k-rotate" :class="{ 'is-dragging': dragging }">
    <!-- Focusable slider surface: drag rotates the disc; arrow keys work after pointer focus. -->
    <div
      ref="canvasEl"
      class="k-canvas k-canvas--rotate"
      :class="{ 'is-locked': isLocked, 'is-dragging': dragging }"
      role="slider"
      :aria-label="copy.rotateLabel"
      :aria-describedby="hintId"
      :aria-valuemin="0"
      :aria-valuemax="359"
      :aria-valuenow="ariaValue"
      :aria-valuetext="ariaValueText"
      :aria-disabled="isLocked ? 'true' : undefined"
      :tabindex="isLocked ? -1 : 0"
      :style="{ aspectRatio }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture="onLostPointerCapture"
      @keydown="onKeyDown"
    >
      <img
        class="k-canvas__bg"
        :src="challenge.images.background"
        alt=""
        draggable="false"
        aria-hidden="true"
      />
      <!-- Inner disc artwork rotates; the dashed ring below marks the alignment target. -->
      <img
        v-if="challenge.images.inner"
        class="inner"
        :src="challenge.images.inner"
        alt=""
        draggable="false"
        aria-hidden="true"
        :style="innerStyle"
      />
      <span class="k-rotate__ring" :style="ringStyle" aria-hidden="true"></span>
    </div>
    <!-- Visual mirror of aria-valuetext; hidden from AT so the angle is not announced twice. -->
    <div class="k-rotate-bar" aria-hidden="true">
      <span class="k-rotate-readout">
        <svg viewBox="0 0 24 24" width="14" height="14" focusable="false">
          <path
            d="M19 8.5a8 8 0 1 0 1 5.5M19 4v4.5h-4.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span>{{ readoutText }}</span>
      </span>
    </div>
    <!-- Screen-reader keyboard hint referenced by aria-describedby. -->
    <span :id="hintId" class="k-sr-only">{{ copy.keyboardHint }}</span>
  </div>
</template>
