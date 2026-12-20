<script setup lang="ts">
import { computed, ref } from 'vue';
import { useClickPad } from '../composables/useClickPad';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, ClickSample, RelativePoint, SequenceClickAnswer } from '../types';

/**
 * Ordered multi-pick interaction: each pick adds a numbered marker and the
 * final pick (`params.maxClicks`, default 3) submits ordered 0..10000 points.
 * Clear removes markers but keeps the click index for telemetry continuity.
 * The pick state, keyboard reticle and answer assembly live in `useClickPad`;
 * this component only renders the sequence-specific markers and progress bar.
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

const copy = computed(() => getCopy(props.locale));
const canvasEl = ref<HTMLDivElement | null>(null);
// Unique id so multiple cards on one page each have their own aria-describedby target.
const hintId = `kst-sequence-hint-${Math.random().toString(36).slice(2, 8)}`;

// Non-finite or <1 `maxClicks` falls back to 3; valid values are floored.
const maxClicks = computed(() => {
  const raw = Number(props.challenge.params?.maxClicks ?? 3);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 3;
});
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
} = useClickPad<SequenceClickAnswer>({
  disabled: () => props.disabled,
  canvasEl,
  maxSelections: () => maxClicks.value,
  // The final pick emits synchronously; the parent switches to `verifying` on `submit`.
  submitDelayMs: 0,
  buildSubmit: (points) => ({ kind: 'sequence-click', points }),
  onInteract: () => emit('interact'),
  onPointerSample: (point) => emit('pointer-sample', point),
  onClickSample: (sample) => emit('click-sample', sample),
  onSubmit: (answer) => emit('submit', answer),
});

const progressText = computed(() =>
  formatCopy(copy.value.sequenceProgress, {
    selected: markers.value.length,
    total: maxClicks.value,
  }),
);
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
