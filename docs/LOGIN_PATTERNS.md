# Login and verification patterns

**English** | [简体中文](zh-CN/LOGIN_PATTERNS.md)

`@hzaeonai/kestrel-vue3` is the browser-side verification component. It renders a
challenge and returns a short-lived ticket through the `verified` event. It does
not own accounts, passwords, sessions or authorization, and it does not validate
tickets. Your application backend verifies the ticket with the separately
licensed Kestrel server before checking credentials or performing the protected
action.

## Choose where verification belongs

| Pattern | Use when | How it works |
|---|---|---|
| Inline challenge | Ordinary sign-in with stable, low risk | Account, password and challenge share one form. Send credentials with a ticket only after `verified`. |
| Deferred modal | You want a clean form or risk-triggered step-up | Clicking **Sign in** sends no credentials; it opens the modal. Send credentials and the ticket only after `verified`. |
| Passkey / WebAuthn | Phishing-resistant sign-in or step-up | Assertions generally need no additional human challenge. Keep RP configuration, challenge lifetime and rate limits; use risk-based checks for registration, recovery or fallback. |
| MFA / OTP | High-value accounts or actions | Gate code delivery by risk before sending SMS/email to prevent bombing. Verification itself normally needs no repeated challenge unless risk is high. |
| SSO / OIDC | Enterprise or federated identity | Apply policy at your application callback, local fallback and account-linking steps. Do not inject challenges into the identity provider. |
| Registration, recovery, password change, high-risk transactions | Irreversible or sensitive actions | Use a dedicated `scene` and its own policy. A retry budget must stay `1` for irreversible actions; do not weaken them for convenience. |
| Authorized machine agents | Explicitly approved automation | Use a separate, admin-issued grant scoped to scenes, uses and expiry and revocable by the operator. Never make an agent impersonate a browser or share a human ticket. |

The SDK implements only the browser component. Passkey/WebAuthn, MFA/OTP,
SSO/OIDC, account recovery and agent grants are integration strategies: your
backend, identity provider or separately licensed Kestrel platform provides
them. This SDK and this repository do not include those backends.

## Two front-end flows

`mode` controls where the challenge appears, not whether credentials are sent.
Both examples use this header helper: a missing, malformed or non-positive
`X-Kestrel-Ticket-Retry-Remaining` means there is no retry budget.

```ts
function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
```

### Inline: collect the ticket, then submit

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref<string | null>(null);
const error = ref('');
const busy = ref(false);

function onVerified(event: VerifiedEvent) { ticket.value = event.ticket; }

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kestrel-Ticket': ticket.value },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    if (response.ok) { ticket.value = null; /* store the session and navigate */ return; }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = 'Incorrect password. You can try again.';
      passwordInput.value?.focus();
      return; // keep the same ticket and password state
    }
    ticket.value = null;
    error.value = 'Sign-in failed. Verify again and retry.';
    await captcha.value?.reset();
  } catch {
    ticket.value = null;
    error.value = 'Network error. Verify again before retrying.';
    await captcha.value?.reset();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="login">
    <input v-model="username" autocomplete="username" aria-label="Username" />
    <input ref="passwordInput" v-model="password" type="password"
      autocomplete="current-password" aria-label="Password" />
    <KestrelCaptcha ref="captcha" api-base="/kestrel" scene="login" @verified="onVerified" />
    <p role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy || !ticket">Sign in</button>
  </form>
</template>
```

### Deferred modal: no credentials before verification

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref<string | null>(null);
const error = ref('');
const busy = ref(false);

function begin() {
  error.value = '';
  if (!username.value.trim() || !password.value) {
    error.value = 'Enter your username and password.';
    return;
  }
  if (ticket.value) { void login(); return; } // same ticket after a retryable 401
  captcha.value?.open(); // only now show a challenge; no credentials sent yet
}

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kestrel-Ticket': ticket.value },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    captcha.value?.close();
    if (response.ok) {
      ticket.value = null;
      password.value = '';
      await captcha.value?.reset(); // needed only if this page can sign in again
      return;
    }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = 'Incorrect password. You can try again.';
      passwordInput.value?.focus();
      return;
    }
    ticket.value = null;
    error.value = 'Sign-in failed. Verify again and retry.';
    await captcha.value?.reset();
  } catch {
    ticket.value = null;
    error.value = 'Network error. Verify again before retrying.';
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
  if (!busy.value && !ticket.value) void captcha.value?.reset(); // abandoned challenge
}
</script>

<template>
  <form @submit.prevent="begin">
    <input v-model="username" autocomplete="username" aria-label="Username" />
    <input ref="passwordInput" v-model="password" type="password"
      autocomplete="current-password" aria-label="Password" />
    <KestrelCaptcha ref="captcha" mode="modal" :auto-load="false" api-base="/kestrel"
      scene="login" @verified="onVerified" @closed="onClosed" />
    <p role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy">Sign in</button>
  </form>
</template>
```

`verified` carries `event.ticket`; `open()` loads a challenge when needed,
`close()` dismisses the dialog outside verification, and `reset()` drops the
current challenge and ticket and loads a new challenge. Cancel in the modal must
send nothing. Disable login while a request is in flight so two requests cannot
spend the same ticket.

## Ticket retry boundaries and failure handling

The SDK protocol only issues tickets. The backend consumes them. In the Kestrel
Spring Boot starter, `@KestrelProtected` defaults to `retryableAttempts=1`
(strict single use), while the login example explicitly configures `3`.
`retryableAttempts=N` allows at most `N` protected requests with that ticket,
including the first. `KestrelVerifier.verifyTicket` remains strictly single-use.
Restoration applies only to a **final HTTP 401** while the ticket is unexpired
and retry budget remains. Success, `403`, `429`, `5xx`, other final failures,
ticket expiry, a wrong `scene` and an exhausted budget do not restore it.

After consuming the ticket, the starter reports the remaining restorable budget
in `X-Kestrel-Ticket-Retry-Remaining`: for `N=3` that is `2`, then `1`, then
`0`; the default and single-use paths report `0`. Read this header from **your
backend's** login response. It is advanced on the next request only if the
browser actually retries with the same ticket. Cross-origin browsers can read it
only when the backend sends
`Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`.

| Your login result | What to do with the ticket |
|---|---|
| 2xx | Clear it. Close or reset the widget before reusing the page. |
| Final 401 and header `> 0` | Keep the same ticket, keep username and password state, focus the password field. Do not request a new challenge. |
| 401 with header `0`, missing or unreadable | Clear the ticket and call `reset()`; verify again before retrying. A non-starter backend has no retry budget. |
| `403 KESTREL_REQUIRED` or `KESTREL_INVALID_TICKET`, expiry, wrong scene | Clear the ticket and call `reset()`. Do not fall back to unprotected access. |
| 429, 5xx, other 4xx, network error or ambiguous result | Clear the ticket and call `reset()` before retrying. Honour `Retry-After`; use `401` only for wrong credentials, never for rate limits or service failures. |

This is a security trade-off: one solved challenge buys at most `N` password
attempts. The default `1` is strictest; `3` in the login example only avoids
forcing a new challenge after a password typo. Account/IP rate limits, failure
counters and lockout remain necessary and are not part of the SDK.

## Accessibility and error handling

- Inline cards and modals expose labelled regions/dialogs, keyboard controls,
  focus rings, live regions and reduced-motion behaviour. The SDK handles modal
  focus trapping, Escape/backdrop close, scroll lock and focus return.
- Keep username state after a failed attempt. Do not clear the password unless
  necessary; focus the password field after a retryable 401 and place the error
  near it. Announce errors with `role="alert"` or a polite live region, and do
  not rely on colour alone.
- Disable duplicate submissions while the request is pending. Never open a
  second challenge for a still-valid retryable ticket. In deferred mode, do not
  send credentials before `verified`.
- Keep tickets in page memory only, never in logs or URL query strings, and let
  the backend report non-sensitive failure details.

The [Vue quickstart](../examples/vue-quickstart/src/App.vue) implements the
inline pattern. The separate Kestrel reference application implements both
inline and submit-then-modal flows; it is not part of this Apache-2.0 SDK
repository. See [INTEGRATION.md](INTEGRATION.md) for full login and backend
examples, and [PROTOCOL.md](PROTOCOL.md#3-ticket-consumption-on-your-backend)
for the wire-level ticket contract.
