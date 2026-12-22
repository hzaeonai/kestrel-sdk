<script>
  import KestrelCaptcha from '@hzaeonai/kestrel-web/svelte';

  let { options, flow } = $props();
  let captcha;

  export function reset() {
    return captcha?.getElement().reset();
  }
</script>

<KestrelCaptcha
  bind:this={captcha}
  options={$options}
  onloaded={flow.loaded}
  onverified={flow.verified}
  onerror={flow.error}
/>
