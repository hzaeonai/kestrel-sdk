# Integration guide

**English** | [简体中文](zh-CN/INTEGRATION.md)

This guide walks through adding `@hzaeonai/kestrel-vue3` to a Vue 3 application: installing
it, registering the component, wiring the login form to a backend login endpoint,
using modal mode, customizing theme and locale, and mounting it safely in Nuxt
or another SSR framework.

The SDK is client-only. You need a running Kestrel server (separately licensed)
and your own application backend that consumes the one-time ticket. Neither is
included in this repository. For choosing inline versus deferred modal login
and for Passkey/WebAuthn, MFA/OTP, SSO/OIDC and sensitive-action strategies,
see [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md).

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

From your application directory, install the SDK from [npm](https://www.npmjs.com/package/@hzaeonai/kestrel-vue3).

```bash
npm install @hzaeonai/kestrel-vue3@2.0.0
```

If your environment cannot reach the public registry, use the matching tarball
from your delivery. You can also run `npm ci` and `npm pack` in the SDK source
checkout, then install the tarball reported by `npm pack` in your application.
Use the checkout’s `package.json` for its name and version. The examples below target the npm release above.

## Register the component (vanilla Vue 3)

A minimal Vite + Vue 3 entry registers the component globally and loads the
stylesheet once:

```ts
// main.ts
import { createApp } from 'vue';
import KestrelCaptcha from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';
import App from './App.vue';

createApp(App).component('KestrelCaptcha', KestrelCaptcha).mount('#app');
```

Local imports work equally well and are the recommended style in `<script setup>`:

```vue
<script setup lang="ts">
import { KestrelCaptcha } from '@hzaeonai/kestrel-vue3';
</script>
```

The package exports the component as both the default and a named export. If you
already import CSS through a global entry, do not import `style.css` again in
every component; one import is enough. Component CSS is loaded from the package
export `@hzaeonai/kestrel-vue3/style.css`, not injected automatically at runtime.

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
} from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const ticket = ref('');
const error = ref('');
const busy = ref(false);
const passwordInput = ref<HTMLInputElement | null>(null);

function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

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
      // The starter restores the same ticket only for a final 401 with
      // unspent budget. Keep it and focus the password field for a retry.
      if (response.status === 401 && retryBudget(response) > 0) {
        error.value = 'Incorrect password. Your verification is still valid; try again.';
        passwordInput.value?.focus();
        return;
      }
      // A 0/missing budget, 403, other failure or ambiguous result means the
      // ticket is spent or rejected: clear it and request a new challenge.
      ticket.value = '';
      await captcha.value?.reset();
      error.value = 'Sign-in failed. Please complete the check again.';
      return;
    }

    // Success: the ticket is spent. Clear it and create the session.
    ticket.value = '';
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
      <input ref="passwordInput" v-model="password" type="password" autocomplete="current-password" />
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
- Read the login response's `X-Kestrel-Ticket-Retry-Remaining` header. Keep the
  ticket only on a final `401` with `> 0`: focus the password field and retry
  without a new challenge. On a `401` with `0`/missing header, on any `403`
  (including `KESTREL_INVALID_TICKET` and `KESTREL_REQUIRED`), on other
  failures, or after a network error, clear the ticket and call `reset()`.
  Expiry, a wrong scene or an exhausted budget also requires a fresh ticket.
- A ticket is single-use by default. The starter's explicit `retryableAttempts`
  budget is finite; never treat `401` as unlimited retry. Keep account/IP rate
  limiting and lockout in place.
- After a successful login the ticket is spent. Clear it. If the page remains
  mounted and may be used again, call `reset()` or remount the component before
  the next verification.
- The `locale` prop in this snippet is static. See
  [Locale, title and appearance](#locale-title-and-appearance) for a switcher.

A ready-to-run version of this flow, with a locale switcher and localized
messages, lives in [examples/vue-quickstart](../examples/vue-quickstart).

## Backend flow and ticket consumption

The browser flow is:

1. `KestrelCaptcha` posts to `/v1/challenge` with the scene, locale and signals.
2. On `ALLOW`, the SDK already has a ticket. On `CHALLENGE`, it displays the returned challenge and posts the answer and telemetry to `/v1/verify`. Only `PASS` yields a ticket on that path.
3. Either successful path emits `verified`. The sign-in form sends the ticket and credentials to its own endpoint.
4. In the Spring Boot integration, the Starter runs inside your application. The `@KestrelProtected("login")` interceptor consumes the ticket for the `login` scene before the handler checks credentials. That handler performs the business action and creates the session.

Illustrative backend pseudo-code (framework-agnostic; `consumeKestrelTicket`
stands for the server-side ticket-verification call of your Kestrel integration,
not an HTTP endpoint exported by this SDK):

```ts
// POST /api/login — your application backend (pseudo-code).
app.post('/api/login', async (req, res) => {
  const ticket = req.header('X-Kestrel-Ticket');

  // 1. Consume the ticket FIRST with a strict single-use integration.
  // The Spring Boot starter can instead opt into a bounded retry budget.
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
- **A ticket is single-use by default.** The Spring Boot starter's
  `@KestrelProtected` defaults `retryableAttempts=1`, and
  `KestrelVerifier.verifyTicket` is always strictly single-use. The login example
  explicitly configures `retryableAttempts=3`, which permits at most three
  protected requests with the same ticket (including the first). Only a final
  HTTP `401` while the ticket is unexpired and budget remains restores the same
  ticket. A 2xx result, any other final status (including 403/429/5xx), ticket
  expiry, a wrong scene or an exhausted budget does not restore it. This finite
  budget is not unlimited retry.
- **The header name is your choice.** The Kestrel Spring Boot starter reads
  `X-Kestrel-Ticket` by default. The wire protocol defines the ticket value and
  consumption semantics, not the header your own endpoint uses.
- **Never validate tickets in the browser.** The ticket is not a JWT and carries
  no client-readable claims; only the server-side integration can check and
  consume it.
- **Use HTTPS.** Tickets and passwords are bearer material during transit.

### Reading the retry header

After consuming a ticket, the starter returns
`X-Kestrel-Ticket-Retry-Remaining` on its response: with
`retryableAttempts=3` the values are `2`, `1`, `0`; the default/single-use path
returns `0`. The header is informational; server state decides whether the
ticket can still be restored. The SDK does not parse or validate tickets, so
your login page reads this header from **your backend's** response:

| Login response from your backend | Ticket action |
|---|---|
| 2xx | Clear the ticket; close/reset the widget before reusing the page. |
| Final `401` and header `> 0` | Keep the same ticket and password state; focus the password input; retry without a new challenge. |
| `401` with header `0`, missing or malformed | Clear the ticket and call `reset()`. A custom backend without a retry budget has no budget. |
| `403 KESTREL_INVALID_TICKET` / `KESTREL_REQUIRED`, expiry or wrong scene | Clear the ticket and call `reset()`; do not fall back to unprotected access. |
| 429, 5xx, other 4xx, network error or ambiguous result | Clear the ticket and call `reset()` before retrying. Honour `Retry-After`; use 401 only for wrong credentials. |

For cross-origin apps, your backend must send
`Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`, otherwise
JavaScript sees the header as missing. Rate limiting, failure counters and
account lockout remain required: one solved challenge can never replace them.

See [PROTOCOL.md](PROTOCOL.md#3-ticket-consumption-on-your-backend) for the
authoritative ticket rules and organization-specific error codes
(`KESTREL_REQUIRED`, `KESTREL_INVALID_TICKET`), and
[LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) for complete login patterns.

## Modal mode: submit, then verify

Use `mode="modal"` for a deferred step-up: collect username and password in a
clean form, then call `open()` when the user clicks **Sign in**. Do not send
credentials to your login endpoint until `verified`. The dialog is teleported
to `body`, traps focus, closes on Escape or backdrop click, and restores focus
when closed. Pass `:auto-load="false"` so no challenge is requested until the
first `open()`.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref('');
const error = ref('');
const busy = ref(false);

function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function begin() {
  error.value = '';
  if (!username.value.trim() || !password.value) {
    error.value = 'Enter your username and password.';
    return;
  }
  if (ticket.value) { void login(); return; } // same ticket after a retryable 401
  captcha.value?.open(); // no credentials have been sent
}

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': ticket.value,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    captcha.value?.close();
    if (response.ok) {
      ticket.value = '';
      password.value = '';
      await captcha.value?.reset(); // only if this page can sign in again
      return;
    }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = 'Incorrect password. Your verification is still valid; try again.';
      passwordInput.value?.focus();
      return;
    }
    ticket.value = '';
    error.value = 'Sign-in failed. Please complete the check again.';
    await captcha.value?.reset();
  } catch {
    ticket.value = '';
    error.value = 'Network error. Please complete the check again.';
    await captcha.value?.reset();
  } finally {
    busy.value = false;
  }
}

async function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  await login();
}

function onClosed() {
  if (!busy.value && !ticket.value) void captcha.value?.reset();
}
</script>

<template>
  <form @submit.prevent="begin">
    <label>
      Username
      <input v-model="username" autocomplete="username" />
    </label>
    <label>
      Password
      <input ref="passwordInput" v-model="password" type="password"
        autocomplete="current-password" />
    </label>

    <KestrelCaptcha
      ref="captcha"
      mode="modal"
      :auto-load="false"
      api-base="/kestrel"
      scene="login"
      @verified="onVerified"
      @closed="onClosed"
    />

    <p v-if="error" role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy">Sign in</button>
  </form>
</template>
```

Notes:

- `begin()` validates the form and opens the modal; no login request is sent
  until `verified` delivers `event.ticket`. Closing the modal before that sends
  nothing. Disable the submit button while a login request is in flight so two
  requests cannot spend the same ticket.
- Call `open()` on the component ref after it is mounted. It shows the dialog,
  locks page scrolling, moves focus to the card, and loads a challenge if the
  status is `idle`, `error` or `blocked`.
- `close()` is ignored while an answer is being verified. Escape and backdrop
  clicks use the same rule.
- While the initial load is in flight, closing aborts it and returns the widget
  to `idle`. With `:auto-load="false"` and an unopened dialog, no request is made.
- `close()` is safe after `verified`: it emits `closed`. The login example then
  submits credentials and reads `X-Kestrel-Ticket-Retry-Remaining`; a final 401
  with `> 0` keeps the ticket and focuses the password input. A `0`/missing
  budget, 403 or other failure clears the ticket and calls `reset()`.
- The dialog is rendered only while open. The ref stays available on the
  component instance.
- For an `autoLoad: true` modal, the challenge starts loading when the component
  mounts, before it is visible. Prefer `:auto-load="false"` with modal mode.

See [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) for the inline flow, deferred modal
variants and ticket-retry boundaries.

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

Load this override CSS after `@hzaeonai/kestrel-vue3/style.css`. If you support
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
import { KestrelCaptcha, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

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
import KestrelCaptcha from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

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
import { KestrelCaptcha } from '@hzaeonai/kestrel-vue3';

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
- If the browser calls your login API cross-origin, expose
  `X-Kestrel-Ticket-Retry-Remaining` with
  `Access-Control-Expose-Headers`; otherwise reading the header returns
  `null`, which must be treated as no retry budget.
- The SDK does not load remote fonts, images or scripts. Challenge images are
  embedded in the JSON response from your configured server.

See [FAQ.md](FAQ.md#cors-and-network) for CORS, mixed content and proxy examples.

## Related documents

- [API.md](API.md) — props, events, exposed methods and types.
- [THEMING.md](THEMING.md) — tokens, dark mode, motion and class hooks.
- [PROTOCOL.md](PROTOCOL.md) — wire protocol, ticket semantics and errors.
- [FAQ.md](FAQ.md) — troubleshooting.
- [examples/README.md](../examples/README.md) — running the example app.
