<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getCopy } from '../i18n';
import type {
  ChallengeData,
  RelativePoint,
  SlideAnswer,
} from '../types';
import {
  clamp01,
  roundNormalized,
  slideProgressToNormalized,
  toRelativePoint,
} from '../utils';

/**
 * Slider puzzle interaction for `SLIDER` challenges: `progress` (0..1) drives
 * both the piece offset and the 0..10000 answer. Pointer drags use capture and
 * snap back below 0.02; keyboard arrows/Home/End adjust and Enter/Space submits.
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
  (event: 'submit', answer: SlideAnswer): void;
}>();

interface DragState {
  pointerId: number;
  startX: number;
  startProgress: number;
  travel: number;
}

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
const handleEl = ref<HTMLDivElement | null>(null);
// `submitted` stops a second pointerup/key from sending a duplicate answer.
const progress = ref(0);
const dragging = ref(false);
const submitted = ref(false);
let drag: DragState | null = null;

const canvas = computed(() => props.challenge.canvas);
const params = computed(() => {
  const value = props.challenge.params ?? {};
  return {
    pieceTop: value.pieceTop ?? 0,
    pieceWidth: value.pieceWidth ?? 0,
    pieceHeight: value.pieceHeight ?? 0,
    maxSlide: value.maxSlide ?? 0,
  };
});

// Never let the piece leave the logical canvas, even if a server sends a
// maxSlide larger than the available room.
const effectiveMaxSlide = computed(() =>
  Math.min(Math.max(0, params.value.maxSlide), Math.max(0, canvas.value.width - params.value.pieceWidth)),
);

const aspectRatio = computed(() => `${canvas.value.width} / ${canvas.value.height}`);

/** Piece position as percentages of the logical canvas (scales with responsive width). */
const pieceStyle = computed(() => {
  const width = Math.max(1, canvas.value.width);
  const height = Math.max(1, canvas.value.height);
  return {
    top: `${(params.value.pieceTop / height) * 100}%`,
    width: `${(params.value.pieceWidth / width) * 100}%`,
    height: `${(params.value.pieceHeight / height) * 100}%`,
    // left is a percentage of the containing canvas, so at progress=1 the
    // piece's right edge lands exactly on the canvas's right edge.
    left: `${(progress.value * effectiveMaxSlide.value / width) * 100}%`,
  };
});

// CSS insets the railwrap by half a handle width (24px), so handle centres run
// edge to edge while `left` remains a pure 0..100% of that wrapper.
const fillStyle = computed(() => ({ width: `${progress.value * 100}%` }));
const handleStyle = computed(() => ({ left: `${progress.value * 100}%` }));
/** `aria-valuenow` in the answer's 0..10000 integer scale. */
const normalizedValue = computed(() => roundNormalized(progress.value));
const isLocked = computed(() => props.disabled || submitted.value);

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

function updateProgressFromClientX(clientX: number): void {
  if (!drag) return;
  progress.value = clamp01(drag.startProgress + (clientX - drag.startX) / drag.travel);
}

/**
 * Begin a drag for the primary pointer only. Travel is measured from the actual
 * handle width so the handle centre stays under the pointer; a non-positive
 * travel (unlaid-out container) is ignored.
 */
function onPointerDown(event: PointerEvent): void {
  if (isLocked.value || event.button !== 0 || !event.isPrimary) return;
  const rect = canvasEl.value?.getBoundingClientRect();
  const handle = handleEl.value;
  if (!rect || !handle || rect.width <= 0) return;
  // The handle centre travels across the track minus its own width. Using the
  // same distance for pointer deltas keeps the handle exactly under the
  // pointer while progress still maps to the logical slide range (p * maxSlide).
  const handleWidth = handle.offsetWidth || 48;
  const travel = rect.width - handleWidth;
  if (!(travel > 0)) return;

  emit('interact');
  emitPointer(event.clientX, event.clientY);
  drag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startProgress: progress.value,
    travel,
  };
  dragging.value = true;
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // Pointer capture can be unavailable in older embedded webviews; the
    // drag still works while the pointer remains over the handle.
  }
  handle.focus({ preventScroll: true });
  event.preventDefault();
}

function onPointerMove(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId) return;
  emitPointer(event.clientX, event.clientY);
  updateProgressFromClientX(event.clientX);
  event.preventDefault();
}

/**
 * Finish a drag: release below 0.02 is a nudge (snap back, no submit);
 * otherwise lock locally and emit the 0..10000 integer answer.
 */
function onPointerUp(event: PointerEvent): void {
  if (!drag || drag.pointerId !== event.pointerId) return;
  updateProgressFromClientX(event.clientX);
  emitPointer(event.clientX, event.clientY);
  drag = null;
  dragging.value = false;
  try {
    handleEl.value?.releasePointerCapture(event.pointerId);
  } catch {
    // Ignore an already released capture.
  }

  if (progress.value < 0.02) {
    progress.value = 0;
    return;
  }
  submitted.value = true;
  emit('submit', { kind: 'slide', x: slideProgressToNormalized(progress.value) });
}

/**
 * Abort a drag (pointercancel, lost capture, parent lock): reset to zero before
 * submission, keep the answered position after submission.
 */
function cancelDrag(): void {
  drag = null;
  dragging.value = false;
  if (!submitted.value) progress.value = 0;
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
  emit('submit', { kind: 'slide', x: slideProgressToNormalized(progress.value) });
}

/** ArrowLeft/Right ±0.01 (±0.02 with Shift), Home/End, Enter/Space submits. */
function onKeyDown(event: KeyboardEvent): void {
  if (isLocked.value) return;
  const step = event.shiftKey ? 0.02 : 0.01;

  switch (event.key) {
    case 'ArrowLeft':
      progress.value = clamp01(progress.value - step);
      emit('interact');
      event.preventDefault();
      break;
    case 'ArrowRight':
      progress.value = clamp01(progress.value + step);
      emit('interact');
      event.preventDefault();
      break;
    case 'Home':
      progress.value = 0;
      emit('interact');
      event.preventDefault();
      break;
    case 'End':
      progress.value = 1;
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

// If the parent locks the widget mid-drag, cancel the gesture and snap back.
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled && drag) cancelDrag();
  },
);
</script>

<template>
  <div class="k-slide" :class="{ 'is-dragging': dragging }">
    <!-- Puzzle canvas: decorative piece and background are both described by the prompt. -->
    <div
      ref="canvasEl"
      class="k-canvas k-canvas--slide"
      role="img"
      :aria-label="challenge.prompt.text"
      :style="{ aspectRatio }"
    >
      <img
        class="k-canvas__bg"
        :src="challenge.images.background"
        alt=""
        draggable="false"
        aria-hidden="true"
      />
      <img
        v-if="challenge.images.piece"
        class="k-slide__piece"
        :src="challenge.images.piece"
        alt=""
        draggable="false"
        aria-hidden="true"
        :style="pieceStyle"
      />
    </div>

    <div class="k-slider-track">
      <div class="k-slider-railwrap">
        <div class="k-slider-rail" aria-hidden="true">
          <div class="k-slider-fill" :style="fillStyle"></div>
        </div>
        <!-- Focusable handle with role=slider, 0..10000 value and localized label/value text. -->
        <div
          ref="handleEl"
          class="k-slider-handle"
          :class="{ 'is-dragging': dragging }"
          role="slider"
          aria-orientation="horizontal"
          :aria-label="copy.slideLabel"
          aria-valuemin="0"
          aria-valuemax="10000"
          :aria-valuenow="normalizedValue"
          :aria-valuetext="`${Math.round(progress * 100)}%`"
          :aria-disabled="isLocked ? 'true' : undefined"
          :tabindex="isLocked ? -1 : 0"
          :style="handleStyle"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
          @lostpointercapture="onLostPointerCapture"
          @keydown="onKeyDown"
        >
          <svg viewBox="0 0 26 24" width="24" height="22" aria-hidden="true" focusable="false">
            <path
              d="m8.5 7 5 5-5 5M13.5 7l5 5-5 5"
              fill="none"
              stroke="currentColor"
              stroke-width="2.3"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>
