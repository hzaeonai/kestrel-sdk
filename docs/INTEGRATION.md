# Integration guide

**English** | [简体中文](zh-CN/INTEGRATION.md)

This guide walks through adding `@kestrel/vue3` to a Vue 3 application: installing
it, registering the component, wiring the login form to a backend login endpoint,
using modal mode, customizing theme and locale, and mounting it safely in Nuxt
or another SSR framework.

The SDK is client-only. You need a running Kestrel server (separately licensed)
and your own application backend that consumes the one-time ticket. Neither is
included in this repository.

## Prerequisites

- Vue `^3.2.0` and a bundler that understands Vue single-file components
  (Vite is used by the example).
- A Kestrel server reachable from the browser. The examples assume it is
  mounted at `/kestrel` on the same origin as the app. If the server is mounted
  elsewhere, pass that prefix or full URL as `api-base`.
- A business endpoint (for example `POST /api/login`) on your own backend. It
  must consume the ticket with the Kestrel server's ticket-verification
  integration before it checks credentials.
- Node 20 or newer for building the SDK from source.

Install the SDK from the release tarball, or build it from a checkout:

```bash
# From a release artifact
npm install ./kestrel-vue3-1.0.0.tgz

# Or build the tarball from a checkout
npm ci
npm run build
npm pack
npm install ./kestrel-vue3-1.0.0.tgz   # run in your application
```

There is no public npm registry release yet. Do not use
`npm install @kestrel/vue3` with a remote registry and expect it to resolve.

## Register the component (vanilla Vue 3)

A minimal Vite + Vue 3 entry registers the component globally and loads the
stylesheet once:

```ts
// main.ts
import { createApp } from 'vue';
import KestrelCaptcha from '@kestrel/vue3';
import '@kestrel/vue3/style.css';
import App from './App.vue';

createApp(App).component('KestrelCaptcha', KestrelCaptcha).mount('#app');
```

Local imports work equally well and are the recommended style in `<script setup>`:

```vue
<script setup lang="ts">
import { KestrelCaptcha } from '@kestrel/vue3';
</script>
```

The package exports the component as both the default and a named export. If you
already import CSS through a global entry, do not import `style.css` again in
every component; one import is enough. Component CSS is loaded from the package
export `@kestrel/vue3/style.css`, not injected automatically at runtime.

## Vue 3 single-file component

A complete login form that waits for a ticket, sends it in the
`X-Kestrel-Ticket` header, and resets the widget after a failed attempt:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@kestrel/vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const ticket = ref('');
const error = ref('');
const busy = ref(false);

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  error.value = '';
}

async function login() {
  if (!ticket.value) {
    error.value = 'Complete the security check first.';
    return;
  }

  busy.value = true;
  error.value = '';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': ticket.value,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    if (!response.ok) {
      // The backend consumes the ticket before checking the password, so a
      // failed login still used it up. Discard the ticket and get a fresh one.
      ticket.value = '';
      await captcha.value?.reset();
      error.value = 'Sign-in failed. Please complete the check again.';
      return;
    }

    // Success: create the session, then navigate wherever you need to go.
  } catch {
    // The request may have reached the backend, so the ticket may be spent.
    // Resetting is always safe; an unused ticket simply expires.
    ticket.value = '';
    await captcha.value?.reset();
    error.value = 'Network error. Please try again.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="login">
    <label>
      Username
      <input v-model="username" autocomplete="username" />
    </label>

    <label>
      Password
      <input v-model="password" type="password" autocomplete="current-password" />
    </label>

    <KestrelCaptcha
      ref="captcha"
      api-base="/kestrel"
      scene="login"
      locale="zh-CN"
      @verified="onVerified"
      @failed="(event) => console.warn(event.code)"
      @error="(event) => console.warn(event.code)"
    />

    <p v-if="error" role="alert">{{ error }}</p>

    <button type="submit" :disabled="busy">
      {{ busy ? 'Signing in…' : 'Sign in' }}
    </button>
  </form>
</template>
```

Key points:

- The page owns the form and credentials. The SDK never reads them and never
  calls `/api/login`.
- `verified` fires for a normal `PASS` and for an `ALLOW` silent pass. Handle both
  the same way: keep the ticket just long enough to send the protected request.
- Send the ticket in a request header, not a query string, and never log it.
- On **any** failed business request, clear the stored ticket and call `reset()`.
  The ticket is consumed before the password is checked, so a wrong password
  still spends it. A network failure is ambiguous; resetting is the safe choice.
- After a successful login the ticket is spent too. If the page remains mounted
  and may be used again, call `reset()` or remount the component before the next
  verification.
- The `locale` prop in this snippet is static. See
  [Locale, title and appearance](#locale-title-and-appearance) for a switcher.

A ready-to-run version of this flow, with a locale switcher and localized
messages, lives in [examples/vue-quickstart](../examples/vue-quickstart).

## Backend flow and ticket consumption

The browser flow is:

1. `KestrelCaptcha` posts to `/v1/challenge` with the scene, locale and signals.
2. The server answers with a challenge (or `ALLOW` plus a ticket).
3. The user solves it; the SDK posts the answer and telemetry to `/v1/verify`.
4. The server answers `PASS` and a ticket, or an error. The SDK emits `verified`
   with the ticket.
5. Your frontend calls your backend with the ticket. Your backend consumes the
   ticket through the Kestrel server's ticket-verification integration, **then**
   checks credentials and performs the protected action.

Illustrative backend pseudo-code (framework-agnostic; `consumeKestrelTicket`
stands for the server-side ticket-verification call of your Kestrel integration,
not an HTTP endpoint exported by this SDK):

```ts
// POST /api/login — your application backend (pseudo-code).
app.post('/api/login', async (req, res) => {
  const ticket = req.header('X-Kestrel-Ticket');

  // 1. Consume the ticket FIRST. This is atomic and single-use.
  const verified = await consumeKestrelTicket(ticket, 'login');
  if (!verified) {
    return res.status(403).json({ code: 'KESTREL_INVALID_TICKET' });
  }

  // 2. Only then check the credentials.
  const user = await authenticate(req.body.username, req.body.password);
  if (!user) {
    return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
  }

  // 3. Create the session.
  return res.json({ ok: true });
});
```

Rules that matter:

- **Consume before credentials.** A ticket that is checked after a successful
  password check is not protecting anything: an attacker can simply skip the
  captcha and try passwords.
- **One action per ticket.** The action passed to the ticket consumer must equal
  the `scene` passed to `KestrelCaptcha`. A ticket for `login` cannot be used for
  `password-reset`.
- **A failed login still consumes the ticket.** The client must then reset the
  widget and obtain a new ticket, as the example does.
- **The header name is your choice.** The Kestrel Spring Boot starter reads
  `X-Kestrel-Ticket` by default. The wire protocol defines the ticket value and
  consumption semantics, not the header your own endpoint uses.
- **Never validate tickets in the browser.** The ticket is not a JWT and carries
  no client-readable claims; only the server-side integration can check and
  consume it.
- **Use HTTPS.** Tickets and passwords are bearer material during transit.

See [PROTOCOL.md](PROTOCOL.md#3-ticket-consumption-on-your-backend) for the
authoritative ticket rules and organization-specific error codes
(`KESTREL_REQUIRED`, `KESTREL_INVALID_TICKET`).

## Modal mode

Use `mode="modal"` when the verification should be opened on demand instead of
embedded in the form. The dialog is teleported to `body`, traps focus, closes on
Escape or backdrop click, and restores focus when closed. Pass
`:auto-load="false"` so no challenge is requested until the first `open()` call.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@kestrel/vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const ticket = ref('');

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  // Optional: close the dialog right after verification. Otherwise it stays
  // on the success state until the user closes it.
  // captcha.value?.close();
}
</script>

<template>
  <button type="button" @click="captcha?.open()">Verify to continue</button>

  <KestrelCaptcha
    ref="captcha"
    mode="modal"
    :auto-load="false"
    api-base="/kestrel"
    scene="login"
    @verified="onVerified"
  />
</template>
```

Notes:

- Call `open()` on the component ref after it is mounted. It shows the dialog,
  locks page scrolling, moves focus to the card, and loads a challenge if the
  status is `idle`, `error` or `blocked`.
- `close()` is ignored while an answer is being verified. Escape and backdrop
  clicks use the same rule.
- While the initial load is in flight, closing aborts it and returns the widget
  to `idle`. With `:auto-load="false"` and an unopened dialog, no request is made.
- If you want the success message to remain visible, do not close in
  `onVerified`; the dialog stays on `success` until you close it, reset it, or
  unmount. Closing in `onVerified` also emits `closed`.
- The dialog is rendered only while open. The ref stays available on the
  component instance.
- For an `autoLoad: true` modal, the challenge starts loading when the component
  mounts, before it is visible. Prefer `:auto-load="false"` with modal mode.

## Locale, title and appearance

`locale` controls all widget copy, error messages, accessible labels and the
locale sent with the challenge request. Supported values are `zh-CN` and
`en-US`; any `en*` tag becomes `en-US` and any other tag becomes `zh-CN`.
Changing the prop discards the current ticket and loads a new challenge.

```vue
<script setup lang="ts">
import { ref, watch } from 'vue';

type Locale = 'zh-CN' | 'en-US';
type Appearance = 'light' | 'dark';

const locale = ref<Locale>('zh-CN');
const appearance = ref<Appearance>('light');

watch(
  locale,
  (value) => {
    // The SDK does not change your document language; do it in the host page.
    document.documentElement.lang = value;
  },
  { immediate: true },
);
</script>

<template>
  <button type="button" @click="locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'">
    {{ locale === 'zh-CN' ? 'English' : '中文' }}
  </button>

  <KestrelCaptcha
    api-base="/kestrel"
    scene="login"
    :locale="locale"
    :appearance="appearance"
  />
</template>
```

- `title` overrides the secondary card title text (`安全验证` / `Security check`
  by default). It is not translated by the SDK; pass a localized string yourself
  if you use it with a language switcher. The Aperture K + lowercase wordmark
  header is a separate brand lockup and is not replaced by `title`.
- `theme` selects a server-side image theme. It is unrelated to CSS theming;
  photo themes are for `SLIDER`/`ROTATE`, studio themes for pick/pair/count,
  and the returned `theme` is authoritative if the server falls back.
- `appearance` selects the light or dark token set. The SDK does not follow
  `prefers-color-scheme` on its own; bind it to your own preference or media
  query listener.
- For colors, radii, fonts and other CSS customization, add a wrapper class and
  override `--kst-*` tokens. See [THEMING.md](THEMING.md) for every token and the
  dark overrides.

```vue
<template>
  <div class="captcha-zone">
    <KestrelCaptcha api-base="/kestrel" scene="login" :locale="locale" />
  </div>
</template>

<style>
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-card-radius: 16px;
}
</style>
```

Load this override CSS after `@kestrel/vue3/style.css`. If you support
`appearance="dark"`, also define the dark values (or scope your overrides to
`[data-appearance='light']`) so the dark token set stays legible.

## Nuxt and SSR

The component uses `Teleport`, pointer geometry, DOM focus management and
per-instance random IDs created during setup. Server-rendered markup should not
be hydrated against it. Render it on the client only.

In Nuxt 3, wrap the component in `<ClientOnly>`:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type VerifiedEvent } from '@kestrel/vue3';
import '@kestrel/vue3/style.css';

const ticket = ref('');

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket; // send it to your login request
}
</script>

<template>
  <ClientOnly>
    <KestrelCaptcha
      api-base="/kestrel"
      scene="login"
      locale="zh-CN"
      @verified="onVerified"
    />
    <template #fallback>
      <div class="captcha-placeholder" aria-hidden="true"></div>
    </template>
  </ClientOnly>
</template>
```

Or register it from a client-only Nuxt plugin once, then import the types where
needed:

```ts
// plugins/kestrel.client.ts
import KestrelCaptcha from '@kestrel/vue3';
import '@kestrel/vue3/style.css';

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.component('KestrelCaptcha', KestrelCaptcha);
});
```

If you use the globally registered component in templates with `vue-tsc`, add a
`GlobalComponents` declaration or import the component locally so template type
checking sees it. No Nuxt module is shipped; this is the same Vue component used
through a normal client-only registration.

For other Vue SSR setups, guard rendering with a mounted flag:

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { KestrelCaptcha } from '@kestrel/vue3';

const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
});
</script>

<template>
  <KestrelCaptcha v-if="mounted" api-base="/kestrel" scene="login" locale="zh-CN" />
</template>
```

Do not import and render `KestrelCaptcha` unconditionally inside a
server-rendered tree. The package should be evaluated for its types and
component definition, but the widget should mount in the browser, as above.
No special loader or server entry is needed.

## Script-tag (UMD) integration

For pages without a bundler, load Vue 3.2+ as a global, then the UMD bundle and
the stylesheet:

```html
<link rel="stylesheet" href="/assets/kestrel-vue3/style.css" />
<script src="/assets/vue.global.prod.js"></script>
<script src="/assets/kestrel-vue3/kestrel-vue3.umd.cjs"></script>
<script>
  const app = Vue.createApp(App);
  app.component('KestrelCaptcha', KestrelVue3.KestrelCaptcha);
  app.mount('#app');
</script>
```

`KestrelVue3.KestrelCaptcha` is the named component export;
`KestrelVue3.default` is the default export. The global `Vue` object must exist
before the UMD script runs. Inline props in kebab-case behave as in the SFC
examples (`api-base`, `auto-load`, `preferred-type`).

## Multiple instances and shared pages

Each `KestrelCaptcha` instance keeps independent state, timers, ticket and
telemetry. Two widgets with different `scene` values are independent; two
widgets with the same scene can both request challenges and their tickets are
interchangeable only for that scene. If you only need one verification per
page, prefer a single instance and use `reset()` for another attempt.

## Content Security Policy and cross-origin notes

- Challenge images arrive as `data:` URLs. A strict `img-src` policy must allow
  `data:` for the images to render.
- Requests go to `apiBase` with `fetch`. If `apiBase` is another origin, add that
  origin to `connect-src` and configure CORS on the Kestrel server. Prefer a
  same-origin reverse proxy; `credentials: 'same-origin'` means cross-origin
  cookies are not sent.
- The SDK does not load remote fonts, images or scripts. Challenge images are
  embedded in the JSON response from your configured server.

See [FAQ.md](FAQ.md#cors-and-network) for CORS, mixed content and proxy examples.

## Related documents

- [API.md](API.md) — props, events, exposed methods and types.
- [THEMING.md](THEMING.md) — tokens, dark mode, motion and class hooks.
- [PROTOCOL.md](PROTOCOL.md) — wire protocol, ticket semantics and errors.
- [FAQ.md](FAQ.md) — troubleshooting.
- [examples/README.md](../examples/README.md) — running the example app.
