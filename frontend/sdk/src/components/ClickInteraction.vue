<script setup lang="ts">
import { computed, ref } from 'vue';
import { useClickPad } from '../composables/useClickPad';
import { getCopy } from '../i18n';
import type { ChallengeData, ClickAnswer, ClickSample, RelativePoint } from '../types';

/**
 * Single-pick interaction for `ICON_PICK` / `SOLID_PICK`: map pointer or keyboard
 * input to canvas-relative 0..1, then submit one point as 0..10000 integers after a
 * short paint delay. Shared pick state (markers, keyboard reticle, pointer mapping,
 * telemetry samples and the 180 ms submit timer) lives in `useClickPad`;
 * all network work stays in the parent card.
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

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// Unique id so multiple cards on one page each have their own aria-describedby target.
const hintId = `kst-click-hint-${Math.random().toString(36).slice(2, 8)}`;
const aspectRatio = computed(
  () => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`,
);

const {
  markers,
  keyboardActive,
  keyboardCursor,
  locked,
  onPointerDown,
  onPointerMove,
  onClick,
  onKeyDown,
} = useClickPad<ClickAnswer>({
  disabled: () => props.disabled,
  canvasEl,
  maxSelections: () => 1,
  submitDelayMs: 180,
  replaceOnPick: true,
  clickIndexMode: 'single',
  buildSubmit: (points) => ({ kind: 'click', points }),
  onInteract: () => emit('interact'),
  onPointerSample: (point) => emit('pointer-sample', point),
  onClickSample: (sample) => emit('click-sample', sample),
  onSubmit: (answer) => emit('submit', answer),
});

const clickMarker = computed(() => markers.value[0] ?? null);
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
