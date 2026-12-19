<script setup lang="ts">
import { computed } from 'vue';
import type { CaptchaAppearance } from '../types';

/**
 * Kestrel `K` mark: a white letter K on a blue rounded square. Purely
 * decorative — the localized title next to it supplies the accessible name,
 * so the SVG is always `aria-hidden`.
 */
const props = withDefaults(
  defineProps<{
    /** Rendered square size in CSS pixels (viewport units; SVG scales crisply). */
    size?: number;
    /** `light` uses the brand blue gradient; `dark` uses lighter stops for dark cards. */
    appearance?: CaptchaAppearance;
  }>(),
  {
    size: 28,
    appearance: 'light',
  },
);

// Several widgets can be mounted in one document, so the gradient id must be
// unique per instance; duplicate ids would make every K mark reuse the first
// gradient (wrong tones after switching appearance).
const suffix = Math.random().toString(36).slice(2, 8);
const gradientId = `kst-k-bg-${suffix}`;
const isLight = computed(() => props.appearance === 'light');
</script>

<template>
  <!-- Kestrel K mark: a white K on a blue rounded square. Decorative only;
       the localized title next to it carries the accessible name. -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 128 128"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    focusable="false"
    class="k-mark"
  >
    <defs>
      <linearGradient :id="gradientId" x1="18" y1="10" x2="112" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0" :stop-color="isLight ? '#3B82F6' : '#60A5FA'" />
        <stop offset="1" :stop-color="isLight ? '#1D4ED8' : '#2563EB'" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="120" height="120" rx="32" :fill="`url(#${gradientId})`" />
    <!-- Hairline inner highlight gives the tile a crisp edge on both appearances. -->
    <rect
      x="4.75"
      y="4.75"
      width="118.5"
      height="118.5"
      rx="31.25"
      fill="none"
      stroke="#FFFFFF"
      stroke-opacity=".18"
      stroke-width="1.5"
    />
    <path d="M43 36V92" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" />
    <path
      d="M86 35L56 63.5L87 93"
      stroke="#FFFFFF"
      stroke-width="14"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
