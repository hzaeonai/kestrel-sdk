<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatCopy, getCopy } from '../i18n';
import type { ChallengeData, NumberAnswer } from '../types';
import { DEFAULT_MAX_VALUE, MAX_MAX_VALUE, MIN_MAX_VALUE } from '../protocol';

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
const submitted = ref(false);
const aspectRatio = computed(() => `${props.challenge.canvas.width} / ${props.challenge.canvas.height}`);
const maxValue = computed(() => {
  const raw = Number(props.challenge.params?.maxValue ?? DEFAULT_MAX_VALUE);
  if (!Number.isFinite(raw)) return DEFAULT_MAX_VALUE;
  return Math.min(MAX_MAX_VALUE, Math.max(MIN_MAX_VALUE, Math.floor(raw)));
});
const values = computed(() => Array.from({ length: maxValue.value }, (_, index) => index + 1));
const locked = computed(() => props.disabled || submitted.value);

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
