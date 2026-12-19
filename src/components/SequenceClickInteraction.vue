<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type {
  ChallengeData,
  ClickSample,
  RelativePoint,
  SequenceClickAnswer,
} from '../types';
import {
  clamp01,
  roundNormalized,
  toRelativePoint,
} from '../utils';

/**
 * Ordered multi-pick interaction: each pick adds a numbered marker and the
 * final pick (`params.maxClicks`, default 3) submits ordered 0..10000 points.
 * Clear removes markers but keeps `clickCount` for telemetry continuity.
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

// Emits telemetry samples during the attempt and one ordered `submit` answer when complete.
const emit = defineEmits<{
  (event: 'interact'): void;
  (event: 'pointer-sample', point: RelativePoint): void;
  (event: 'click-sample', sample: ClickSample): void;
  (event: 'submit', answer: SequenceClickAnswer): void;
}>();

interface SequenceMarker {
  id: number;
  order: number;
  x: number;
  y: number;
}

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// `pending` locks the board after the final marker; submission is synchronous.
// Numbered markers in pick order; cleared by clearMarkers, remounted on a new attempt.
const markers = ref<SequenceMarker[]>([]);
const pending = ref(false);
// Reticle state: the first arrow press reveals it; Enter/Space places a marker at it.
const keyboardActive = ref(false);
const keyboardCursor = ref<RelativePoint>({ x: 0.5, y: 0.5 });
let clickCount = 0;
let markerId = 0;
const hintId = `kst-sequence-hint-${Math.random().toString(36).slice(2, 8)}`;

// Non-finite or <1 `maxClicks` falls back to 3; valid values are floored.
const maxClicks = computed(() => {
  const raw = Number(props.challenge.params?.maxClicks ?? 3);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 3;
});
const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
const locked = computed(() => props.disabled || pending.value);
const progressText = computed(() =>
  formatCopy(copy.value.sequenceProgress, {
    selected: markers.value.length,
    total: maxClicks.value,
  }),
);

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

/**
 * Place the next marker (clamped 0..1). `clickCount` increments on every pick,
 * including picks before a clear, keeping telemetry indices attempt-wide.
 */
function placePoint(relativeX: number, relativeY: number): void {
  if (locked.value) return;
  const x = clamp01(relativeX);
  const y = clamp01(relativeY);
  emit('interact');
  clickCount += 1;
  markerId += 1;
  const order = markers.value.length + 1;
  markers.value = [...markers.value, { id: markerId, order, x, y }];
  emit('click-sample', { x, y, n: clickCount });

  if (markers.value.length >= maxClicks.value) {
    // Lock immediately: the parent switches to `verifying` on `submit`.
    pending.value = true;
    const points = markers.value.map((marker) => ({
      x: roundNormalized(marker.x),
      y: roundNormalized(marker.y),
    }));
    emit('submit', { kind: 'sequence-click', points });
  }
}

function clearMarkers(): void {
  if (locked.value || markers.value.length === 0) return;
  emit('interact');
  markers.value = [];
}

/** Pointer presses only record telemetry; selection happens on click, so drags add no markers. */
function onPointerDown(event: PointerEvent): void {
  if (locked.value || event.button !== 0 || !event.isPrimary) return;
  emit('interact');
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
      keyboardCursor.value = { ...keyboardCursor.value, x: clamp01(keyboardCursor.value.x - step) };
      break;
    case 'ArrowRight':
      keyboardCursor.value = { ...keyboardCursor.value, x: clamp01(keyboardCursor.value.x + step) };
      break;
    case 'ArrowUp':
      keyboardCursor.value = { ...keyboardCursor.value, y: clamp01(keyboardCursor.value.y - step) };
      break;
    case 'ArrowDown':
      keyboardCursor.value = { ...keyboardCursor.value, y: clamp01(keyboardCursor.value.y + step) };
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
    if (event.key !== 'Enter' && event.key !== ' ') {
      keyboardActive.value = true;
      emit('interact');
    }
    event.preventDefault();
  }
}

</script>

<template>
  <div class="k-sequence">
    <!-- Focusable image target; the keyboard-only reticle and markers are decorative. -->
    <div
      ref="canvasEl"
      class="k-canvas k-canvas--click k-canvas--sequence"
      :class="{ 'is-locked': locked }"
      role="img"
      :aria-label="challenge.prompt.text"
      :aria-describedby="hintId"
      :aria-disabled="locked ? 'true' : undefined"
      :tabindex="locked ? -1 : 0"
      :style="{ aspectRatio }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @click="onClick"
      @keydown="onKeyDown"
    >
      <img
        class="k-canvas__bg"
        :src="challenge.images.background"
        alt=""
        draggable="false"
        aria-hidden="true"
      />
      <span
        v-if="keyboardActive && markers.length < maxClicks"
        class="k-key-target"
        :style="{ left: `${keyboardCursor.x * 100}%`, top: `${keyboardCursor.y * 100}%` }"
        aria-hidden="true"
      ></span>
      <!-- Numbered markers are decorative; the progress live region announces the count. -->
      <span
        v-for="marker in markers"
        :key="marker.id"
        class="k-marker k-marker--seq"
        :style="{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }"
        aria-hidden="true"
      >
        <span class="k-marker__ring"></span>
        <span class="k-marker__seq">{{ marker.order }}</span>
      </span>
    </div>
    <div class="k-seq-bar">
      <span class="k-seq-progress" aria-live="polite">{{ progressText }}</span>
      <button
        type="button"
        class="k-btn k-btn--ghost k-clear-btn"
        :disabled="locked || markers.length === 0"
        @click="clearMarkers"
      >
        {{ copy.clear }}
      </button>
    </div>
    <!-- Screen-reader hint describing arrow-key targeting and Enter/Space confirmation. -->
    <span :id="hintId" class="k-sr-only">{{ copy.keyboardHint }}</span>
  </div>
</template>
