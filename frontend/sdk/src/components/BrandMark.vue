<script setup lang="ts">
import { computed } from 'vue';
import type { CaptchaAppearance } from '../types';

/**
 * Canonical Aperture K mark, traced 1:1 from
 * `assets/brand/logo/kestrel-mark-light.svg` / `kestrel-mark-dark.svg`.
 *
 * A rounded stem and two sweeping wing blades form a clear K at 24 px; the
 * circular aperture cut at the wing joint is the brand's focus cue. Purely
 * decorative: the adjacent wordmark/title supplies the accessible name.
 */
const props = withDefaults(
  defineProps<{
    /** Rendered square size in CSS pixels; SVG scales crisply. */
    size?: number;
    /** `light` is for light surfaces; `dark` lightens the mark for dark cards. */
    appearance?: CaptchaAppearance;
  }>(),
  {
    size: 28,
    appearance: 'light',
  },
);

// Several widgets can be mounted in one document, so every gradient id must be
// unique per instance. Shared ids would otherwise make the first rendered
// appearance leak into widgets mounted later.
const suffix = Math.random().toString(36).slice(2, 8);
const stemId = `kst-stem-${suffix}`;
const upperId = `kst-upper-${suffix}`;
const lowerId = `kst-lower-${suffix}`;
const isLight = computed(() => props.appearance === 'light');
</script>

<template>
  <!-- Aperture K: decorative only; the companion wordmark/title carries the accessible name. -->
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
      <linearGradient :id="stemId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" :stop-color="isLight ? '#0B1324' : '#FAFCFF'" />
        <stop v-if="!isLight" offset=".55" stop-color="#DCE7FF" />
        <stop offset="1" :stop-color="isLight ? '#243458' : '#9BB8F2'" />
      </linearGradient>
      <linearGradient :id="upperId" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" :stop-color="isLight ? '#1A43E8' : '#1D43E8'" />
        <stop offset=".55" :stop-color="isLight ? '#2E63FF' : '#3E7BFF'" />
        <stop offset="1" :stop-color="isLight ? '#6BB7FF' : '#8FF0FF'" />
      </linearGradient>
      <linearGradient :id="lowerId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="isLight ? '#233763' : '#6E96FF'" />
        <stop v-if="!isLight" offset=".55" stop-color="#3662FF" />
        <stop offset="1" :stop-color="isLight ? '#08101E' : '#1732C4'" />
      </linearGradient>
    </defs>
    <path
      d="M46 58 C62 57 82 44 100 24 C107 16 118 19 115 30 C107 53 84 80 55 93 C47 97 42 91 43 83 L43 65 C43 60 44 58 46 58 Z"
      :fill="`url(#${upperId})`"
    />
    <path
      d="M45 68 C64 68 87 82 104 103 C111 111 104 119 95 114 C72 103 53 87 43 76 Z"
      :fill="`url(#${lowerId})`"
    />
    <rect x="24" y="20" width="22" height="88" rx="10" :fill="`url(#${stemId})`" />
    <circle cx="49.5" cy="64" r="5.6" :fill="isLight ? '#FFFFFF' : '#070B14'" />
  </svg>
</template>
