<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, ClickSample, NumberAnswer, RelativePoint } from '../types';
import { DEFAULT_MAX_VALUE, MAX_MAX_VALUE, MIN_MAX_VALUE } from '../protocol';
import { resolveClickSamplePoint, toRelativePoint } from '../utils';

/**
 * SHAPE_COUNT: show the count illustration and keypad `1..params.maxValue`.
 * Real pointer movement/presses on the challenge root emit 0..1 pointer
 * samples relative to that root. Every key activation emits one click sample
 * (pointer position, or the activated key's centre for keyboard Enter/Space,
 * which arrives as a `detail === 0` click) and `interact` before `submit`;
 * the pad locks immediately on choose. No bulk or synthetic samples are made.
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
  (event: 'click-sample', sample: ClickSample): void;
  (event: 'submit', answer: NumberAnswer): void;
}>();

const copy = computed(() => getCopy(props.locale));
// Normalisation root for pointer/click coordinates (the whole challenge root).
const rootEl = ref<HTMLElement | null>(null);
// Local lock: the pad disables immediately on choose, before the parent's `verifying` arrives.
const submitted = ref(false);
// One-based click index for telemetry; normally exactly one key press per attempt.
let clickCount = 0;
const aspectRatio = computed(
  () => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`,
);
// The parser normally clamps maxValue, but the component guards itself too:
// 1..10 integer with 8 as the default for missing or non-finite input.
const maxValue = computed(() => {
  const raw = Number(props.challenge.params?.maxValue ?? DEFAULT_MAX_VALUE);
  if (!Number.isFinite(raw)) return DEFAULT_MAX_VALUE;
  return Math.min(MAX_MAX_VALUE, Math.max(MIN_MAX_VALUE, Math.floor(raw)));
});
/** Key values in ascending order; rendered as `data-value` buttons. */
const values = computed(() => Array.from({ length: maxValue.value }, (_, index) => index + 1));
const locked = computed(() => props.disabled || submitted.value);

/** Current challenge-root rect, or null when unlaid-out/zero-sized. */
function rootRect(): DOMRect | null {
  const rect = rootEl.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return rect;
}

function emitPointer(clientX: number, clientY: number): void {
  const rect = rootRect();
  if (!rect) return;
  emit('pointer-sample', toRelativePoint(clientX, clientY, rect));
}

/** Primary pointer presses sample position and start/keep interaction timing. */
function onPointerDown(event: PointerEvent): void {
  if (locked.value || event.button !== 0 || !event.isPrimary) return;
  emit('interact');
  emitPointer(event.clientX, event.clientY);
}

function onPointerMove(event: PointerEvent): void {
  if (locked.value) return;
  emitPointer(event.clientX, event.clientY);
}

/**
 * Submit a valid keypad choice synchronously; out-of-range values are ignored.
 * `interact` and one click sample always precede `submit`; keyboard activation
 * (`detail === 0`) uses the activated key's centre so it gets a meaningful
 * sample and positive duration instead of synthetic 0,0 coordinates.
 */
function choose(value: number, event: MouseEvent): void {
  if (locked.value || value < 1 || value > maxValue.value) return;
  const target =
    typeof HTMLElement !== 'undefined' && event.currentTarget instanceof HTMLElement
      ? event.currentTarget
      : null;
  const point = resolveClickSamplePoint(
    { detail: event.detail, clientX: event.clientX, clientY: event.clientY },
    rootRect(),
    target?.getBoundingClientRect() ?? null,
  );
  emit('interact');
  clickCount += 1;
  emit('click-sample', { x: point.x, y: point.y, n: clickCount });
  submitted.value = true;
  emit('submit', { kind: 'number', value });
}

// Defensive reset when the host reuses the component without changing `key`.
watch(
  () => props.challenge.challengeId,
  () => {
    submitted.value = false;
    clickCount = 0;
  },
);
</script>

<template>
  <div ref="rootEl" class="k-number" @pointerdown="onPointerDown" @pointermove="onPointerMove">
    <!-- The illustration is described by the localized prompt on the parent. -->
    <div
      class="k-canvas k-canvas--number"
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
    </div>
    <!-- Group label is localized; each key's accessible name includes its value. -->
    <div class="k-number-pad" role="group" :aria-label="copy.numberLabel">
      <button
        v-for="value in values"
        :key="value"
        type="button"
        class="k-number-key"
        :data-value="value"
        :disabled="locked"
        :aria-label="formatCopy(copy.numberKeyLabel, { value })"
        @click="choose(value, $event)"
      >
        {{ value }}
      </button>
    </div>
  </div>
</template>
