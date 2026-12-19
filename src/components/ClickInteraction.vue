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
const markers = ref<Marker[]>([]);
const pending = ref(false);
const keyboardActive = ref(false);
const keyboardCursor = ref<RelativePoint>({ x: 0.5, y: 0.5 });
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let markerId = 0;
const hintId = `kst-click-hint-${Math.random().toString(36).slice(2, 8)}`;

const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
const locked = computed(() => props.disabled || pending.value);
const clickMarker = computed(() => markers.value[0] ?? null);

function emitPointer(clientX: number, clientY: number): void {
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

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

function onClick(event: MouseEvent): void {
  if (locked.value) return;
  const rect = canvasEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  emitPointer(event.clientX, event.clientY);
  const point = toRelativePoint(event.clientX, event.clientY, rect);
  placePoint(point.x, point.y);
}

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
    <span :id="hintId" class="k-sr-only">{{ copy.keyboardHint }}</span>
  </div>
</template>
