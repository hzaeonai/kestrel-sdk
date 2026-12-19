<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { getCopy } from '../i18n';
import type {
  ChallengeData,
  ClickAnswer,
  ClickSample,
  RelativePoint,
} from '../types';
import {
  clamp01,
  roundNormalized,
  toRelativePoint,
} from '../utils';

/**
 * Single-pick interaction for `ICON_PICK` / `SOLID_PICK`: map pointer or keyboard
 * input to canvas-relative 0..1, then submit one point as 0..10000 integers after a
 * short paint delay. All network work stays in the parent card.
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

// Emits telemetry samples and one single-point `click` answer via `submit`.
const emit = defineEmits<{
  (event: 'interact'): void;
  (event: 'pointer-sample', point: RelativePoint): void;
  (event: 'click-sample', sample: ClickSample): void;
  (event: 'submit', answer: ClickAnswer): void;
}>();

interface Marker {
  id: number;
  x: number;
  y: number;
}

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// A single pick replaces the previous marker; `pending` locks input during the 180 ms submit delay.
const markers = ref<Marker[]>([]);
const pending = ref(false);
// The keyboard reticle only appears after the first arrow press.
const keyboardActive = ref(false);
const keyboardCursor = ref<RelativePoint>({ x: 0.5, y: 0.5 });
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let markerId = 0;
// Unique id so multiple cards on one page each have their own aria-describedby target.
const hintId = `kst-click-hint-${Math.random().toString(36).slice(2, 8)}`;

const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
const locked = computed(() => props.disabled || pending.value);
const clickMarker = computed(() => markers.value[0] ?? null);

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

/**
 * Record one pick at a relative position and schedule submission. The marker
 * uses clamped 0..1 coordinates; the outgoing point is rounded to 0..10000.
 * The 180 ms delay lets the marker paint before the parent shows its overlay.
 */
function placePoint(relativeX: number, relativeY: number): void {
  if (locked.value) return;
  const x = clamp01(relativeX);
  const y = clamp01(relativeY);
  emit('interact');
  markerId += 1;
  markers.value = [{ id: markerId, x, y }];
  pending.value = true;
  emit('click-sample', { x, y, n: 1 });

  const point = { x: roundNormalized(x), y: roundNormalized(y) };
  // 180 ms lets the marker paint before the parent's verifying overlay covers it.
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    emit('submit', { kind: 'click', points: [point] });
  }, 180);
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

/** Map the click from viewport pixels to canvas-relative coordinates. */
function onClick(event: MouseEvent): void {
  if (locked.value) return;
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emitPointer(event.clientX, event.clientY);
  const point = toRelativePoint(event.clientX, event.clientY, rect);
  placePoint(point.x, point.y);
}

/**
 * Arrow keys move the target by 0.02 (0.05 with Shift) within 0..1 and start
 * telemetry; Enter/Space confirms; other keys stay with the browser.
 */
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
    // Movement starts duration telemetry; submit already starts it inside `placePoint`.
    if (event.key !== 'Enter' && event.key !== ' ') {
      keyboardActive.value = true;
      emit('interact');
    }
    event.preventDefault();
  }
}

// A parent lock during the 180 ms delay cancels the timer and clears the marker.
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
  if (pendingTimer !== null) clearTimeout(pendingTimer);
});
</script>

<template>
  <div class="k-click">
    <!-- Focusable image target described by the keyboard hint; pointer + keyboard share canvasEl coordinates. -->
    <div
      ref="canvasEl"
      class="k-canvas k-canvas--click"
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
        v-if="keyboardActive && !clickMarker"
        class="k-key-target"
        :style="{ left: `${keyboardCursor.x * 100}%`, top: `${keyboardCursor.y * 100}%` }"
        aria-hidden="true"
      ></span>
      <!-- Decorative ripple marker at the committed pointer position. -->
      <span
        v-if="clickMarker"
        :key="clickMarker.id"
        class="k-marker k-marker--click"
        :style="{ left: `${clickMarker.x * 100}%`, top: `${clickMarker.y * 100}%` }"
        aria-hidden="true"
      >
        <span class="k-marker__ring"></span>
        <span class="k-marker__dot"></span>
      </span>
    </div>
    <!-- Screen-reader instructions: arrow keys move the target, Enter/Space confirms. -->
    <span :id="hintId" class="k-sr-only">{{ copy.keyboardHint }}</span>
  </div>
</template>
