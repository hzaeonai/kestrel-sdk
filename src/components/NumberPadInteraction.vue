<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, NumberAnswer } from '../types';
import { DEFAULT_MAX_VALUE, MAX_MAX_VALUE, MIN_MAX_VALUE } from '../protocol';

/**
 * SHAPE_COUNT: show the count illustration and keypad `1..params.maxValue`.
 * A key submits immediately and locks the pad; this type has no pointer samples.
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
  (event: 'submit', answer: NumberAnswer): void;
}>();

const copy = computed(() => getCopy(props.locale));
// Local lock: the pad disables immediately on choose, before the parent's `verifying` arrives.
const submitted = ref(false);
const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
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

/** Submit a valid keypad choice synchronously; out-of-range values are ignored. */
function choose(value: number): void {
  if (locked.value || value < 1 || value > maxValue.value) return;
  submitted.value = true;
  emit('interact');
  emit('submit', { kind: 'number', value });
}

// Defensive reset when the host reuses the component without changing `key`.
watch(
  () => props.challenge.challengeId,
  () => {
    submitted.value = false;
  },
);
</script>

<template>
  <div class="k-number">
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
        @click="choose(value)"
      >
        {{ value }}
      </button>
    </div>
  </div>
</template>
