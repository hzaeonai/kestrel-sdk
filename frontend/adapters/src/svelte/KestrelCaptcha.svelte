<script lang="ts">
  import { onMount } from 'svelte';
  import {
    defineKestrelElement,
    type CaptchaErrorEvent,
    type FailedEvent,
    type KestrelCaptchaProps,
    type KestrelElement,
    type LoadedEvent,
    type VerifiedEvent,
  } from '@hzaeonai/kestrel-web/element';

  interface Props {
    options?: KestrelCaptchaProps;
    onverified?: (detail: VerifiedEvent) => void;
    onfailed?: (detail: FailedEvent) => void;
    onerror?: (detail: CaptchaErrorEvent) => void;
    onloaded?: (detail: LoadedEvent) => void;
    onclosed?: () => void;
  }

  let { options = {}, onverified, onfailed, onerror, onloaded, onclosed }: Props = $props();
  let element: KestrelElement;

  $effect(() => { element.options = options; });
  onMount(() => {
    element.options = options;
    defineKestrelElement();
  });

  export function getElement(): KestrelElement { return element; }
</script>

<kestrel-captcha
  bind:this={element}
  onkestrel-verified={(event: CustomEvent<VerifiedEvent>) => onverified?.(event.detail)}
  onkestrel-failed={(event: CustomEvent<FailedEvent>) => onfailed?.(event.detail)}
  onkestrel-error={(event: CustomEvent<CaptchaErrorEvent>) => onerror?.(event.detail)}
  onkestrel-loaded={(event: CustomEvent<LoadedEvent>) => onloaded?.(event.detail)}
  onkestrel-closed={() => onclosed?.()}
></kestrel-captcha>
