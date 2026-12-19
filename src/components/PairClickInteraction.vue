<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, ClickAnswer, ClickSample, RelativePoint } from '../types';
import { clamp01, roundNormalized, toRelativePoint } from '../utils';

/**
 * Pair-pick interaction for `ICON_PAIR`: collect two picks as numbered markers,
 * then submit a two-point `click` answer in pick order (0..10000 integers) after
 * a short paint beat. Clear resets markers but never the telemetry click index.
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

// Emits telemetry samples during the picks and one two-point `click` answer via `submit`.
const emit = defineEmits<{
  (event: 'interact'): void;
  (event: 'pointer-sample', point: RelativePoint): void;
  (event: 'click-sample', sample: ClickSample): void;
  (event: 'submit', answer: ClickAnswer): void;
}>();

interface PairMarker {
  id: number;
  order: number;
  x: number;
  y: number;
}

/** A pair always selects exactly two matching shapes; params.maxClicks is ignored. */
const PAIR_POINTS = 2;
/** A short beat lets the second marker render before the verification overlay. */
const SUBMIT_DELAY_MS = 160;

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// `pending` stays true during the 160 ms submit timer and locks picks/clearing.
// Numbered markers in pick order; cleared by clear or a fresh attempt.
const markers = ref<PairMarker[]>([]);
const pending = ref(false);
// Reticle state: the first arrow press reveals it; Enter/Space records a pick at it.
const keyboardActive = ref(false);
const keyboardCursor = ref<RelativePoint>({ x: 0.5, y: 0.5 });
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let markerId = 0;
let clickCount = 0;
const hintId = `kst-pair-hint-${Math.random().toString(36).slice(2, 8)}`;

const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
const locked = computed(() => props.disabled || pending.value);
/** Localized progress pill built from `pairProgress` with selected/total counts. */
const progressText = computed(() =>
  formatCopy(copy.value.pairProgress, {
    selected: markers.value.length,
    total: PAIR_POINTS,
  }),
);
/** Screen-reader description combines the prompt label with the keyboard model. */
const screenReaderHint = computed(() => `${copy.value.pairLabel} ${copy.value.keyboardHint}`);

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

/**
 * Record one of the two picks (clamped 0..1, answer rounded to 0..10000). The
 * second pick snapshots both points and starts the 160 ms submit timer.
 */
function placePoint(relativeX: number, relativeY: number): void {
  if (locked.value || markers.value.length >= PAIR_POINTS) return;
  const x = clamp01(relativeX);
  const y = clamp01(relativeY);
  emit('interact');
  clickCount += 1;
  markerId += 1;
  const order = markers.value.length + 1;
  markers.value = [...markers.value, { id: markerId, order, x, y }];
  emit('click-sample', { x, y, n: clickCount });

  if (markers.value.length < PAIR_POINTS) return;

  pending.value = true;
  const points = markers.value.map((marker) => ({
    x: roundNormalized(marker.x),
    y: roundNormalized(marker.y),
  }));
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    emit('submit', { kind: 'click', points });
  }, SUBMIT_DELAY_MS);
}

function clearMarkers(): void {
  if (locked.value || markers.value.length === 0) return;
  emit('interact');
  markers.value = [];
}

function onPointerDown(event: PointerEvent): void {
  if (locked.value || event.button !== 0 || !event.isPrimary) return;
  emit('interact');
  emitPointer(event.clientX, event.clientY);
}

function onPointerMove(event: PointerEvent): void {
  if (locked.value) return;
  emitPointer(event.clientX, event.clientY);
}

/** Map viewport pixels to canvas-relative 0..1 before placing a pick. */
function onClick(event: MouseEvent): void {
  if (locked.value) return;
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emitPointer(event.clientX, event.clientY);
  const point = toRelativePoint(event.clientX, event.clientY, rect);
  placePoint(point.x, point.y);
}

/** Arrows move the target by 0.02 (0.05 with Shift) within 0..1; Enter/Space records a pick. */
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

// A parent lock during the submit delay cancels the timer and clears both markers.
watch(
  () => props.disabled,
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
</script>

<template>
  <div class="k-pair">
    <!-- Focusable image target; markers, reticle and ripple effects are decorative. -->
    <div
      ref="canvasEl"
      class="k-canvas k-canvas--pair"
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
        v-if="keyboardActive && markers.length < 2"
        class="k-key-target"
        :style="{ left: `${keyboardCursor.x * 100}%`, top: `${keyboardCursor.y * 100}%` }"
        aria-hidden="true"
      ></span>
      <span
        v-for="marker in markers"
        :key="marker.id"
        class="k-marker k-marker--pair"
        :style="{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }"
        aria-hidden="true"
      >
        <span class="k-marker__ring"></span>
        <span class="k-marker__seq">{{ marker.order }}</span>
      </span>
    </div>
    <div class="k-seq-bar k-pair-bar">
      <span class="k-seq-progress k-pair-progress" aria-live="polite">{{ progressText }}</span>
      <button
        type="button"
        class="k-btn k-btn--ghost k-clear-btn"
        :disabled="locked || markers.length === 0"
        @click="clearMarkers"
      >
        {{ copy.clear }}
      </button>
    </div>
    <!-- Screen-reader instructions: pick two identical shapes, arrows move, Enter/Space confirms. -->
    <span :id="hintId" class="k-sr-only">{{ screenReaderHint }}</span>
  </div>
</template>
