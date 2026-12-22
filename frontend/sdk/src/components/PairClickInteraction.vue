<script setup lang="ts">
import { computed, ref } from 'vue';
import { useClickPad } from '../composables/useClickPad';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, ClickAnswer, ClickSample, RelativePoint } from '../types';

/**
 * Pair-pick interaction for `ICON_PAIR`: collect two picks as numbered markers,
 * then submit a two-point `click` answer in pick order (0..10000 integers) after
 * a short paint beat. Clear resets markers but never the telemetry click index.
 * Marker state, keyboard reticle and the 160 ms submit timer live in `useClickPad`.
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

/** A pair always selects exactly two matching shapes; params.maxClicks is ignored. */
const PAIR_POINTS = 2;
/** A short beat lets the second marker render before the verification overlay. */
const SUBMIT_DELAY_MS = 160;

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// Unique id so multiple cards on one page each have their own aria-describedby target.
const hintId = `kst-pair-hint-${Math.random().toString(36).slice(2, 8)}`;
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
  clearMarkers,
} = useClickPad<ClickAnswer>({
  disabled: () => props.disabled,
  canvasEl,
  maxSelections: () => PAIR_POINTS,
  submitDelayMs: SUBMIT_DELAY_MS,
  buildSubmit: (points) => ({ kind: 'click', points }),
  onInteract: () => emit('interact'),
  onPointerSample: (point) => emit('pointer-sample', point),
  onClickSample: (sample) => emit('click-sample', sample),
  onSubmit: (answer) => emit('submit', answer),
});

/** Localized progress pill built from `pairProgress` with selected/total counts. */
const progressText = computed(() =>
  formatCopy(copy.value.pairProgress, {
    selected: markers.value.length,
    total: PAIR_POINTS,
  }),
);
/** Screen-reader description combines the prompt label with the keyboard model. */
const screenReaderHint = computed(() => `${copy.value.pairLabel} ${copy.value.keyboardHint}`);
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
