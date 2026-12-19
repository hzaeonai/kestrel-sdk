<script setup lang="ts">
import { computed } from 'vue';
import type { CaptchaAppearance } from '../types';

/**
 * Canonical Aperture K mark, traced 1:1 from
 * `assets/brand/logo/kestrel-mark-light.svg` / `kestrel-mark-dark.svg`.
 * It is an open K built from a navy stem, a blue rising plane and a dark
 * falling plane with the white aperture notch. Purely decorative: the adjacent
 * wordmark/title supplies the accessible name.
 */
const props = withDefaults(
  defineProps<{
    /** Rendered square size in CSS pixels; SVG scales crisply. */
    size?: number;
    /** `light` is for light surfaces; `dark` lightens the stem for dark cards. */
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
        <stop offset="0" :stop-color="isLight ? '#2A50F5' : '#1D43E8'" />
        <stop offset=".58" :stop-color="isLight ? '#4778FF' : '#3E7BFF'" />
        <stop offset="1" :stop-color="isLight ? '#2E55F0' : '#8FF0FF'" />
      </linearGradient>
      <linearGradient :id="lowerId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="isLight ? '#283D6B' : '#6E96FF'" />
        <stop v-if="!isLight" offset=".55" stop-color="#3662FF" />
        <stop offset="1" :stop-color="isLight ? '#0A1222' : '#1732C4'" />
      </linearGradient>
    </defs>
    <path d="M27 14 H45.5 V114 H27 Z" :fill="`url(#${stemId})`" />
    <path d="M49.5 22 L104 14.5 L111 35.5 L55 82 Z" :fill="`url(#${upperId})`" />
    <path d="M49.5 22 L104 14.5 L106.2 21 L51.7 29.2 Z" fill="#FFFFFF" opacity=".28" />
    <path d="M49 59.5 L60 53 L107.5 91.5 L98.5 110.5 L49 82 Z" :fill="`url(#${lowerId})`" />
    <path
      d="M51.4 31.5 L54.5 54.2 L51.4 78.5"
      fill="none"
      :stroke="isLight ? '#F4F6F9' : '#070B14'"
      stroke-width="3.2"
      stroke-linejoin="round"
    />
    <circle cx="49.8" cy="57" r="4.3" :fill="isLight ? '#F4F6F9' : '#070B14'" />
  </svg>
</template>
