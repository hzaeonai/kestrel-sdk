<div align="center">
  <p><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>
  <h1>Kestrel Vue 3 SDK</h1>
  <p><strong>Add risk-adaptive human verification to a Vue 3 sign-in.</strong> When Kestrel clears an attempt, the user can continue without a puzzle. When a check is required, one component renders the server-selected challenge and returns the same short-lived ticket to your application.</p>
  <p><a href="#install">Install the SDK</a> · <a href="#protect-a-sign-in">Protect a sign-in</a> · <a href="#screenshots">Screenshots</a> · <a href="#security-model">Security</a></p>
  <p><a href="#how-the-integration-works">Integration flow</a> · <a href="#component-api">Component API</a> · <a href="#theming-and-language">Theming and language</a> · <a href="#repository-layout">Repository layout</a></p>
  <p><a href="docs/screenshots/en/sdk-banner.png"><img src="docs/screenshots/en/sdk-banner.png" alt="Official Kestrel Vue 3 SDK artwork with the Aperture K mark and the human verification widget" /></a></p>
</div>

## Why Kestrel?

- **Build one verification UI.** Use the same component for sliding, rotation, selection and counting. Kestrel chooses the challenge and verifies the answer. Your team can change server-side policy without rebuilding the form.
- **Keep verification in the product experience.** Choose an inline check or a modal triggered on submit. The widget includes English and Simplified Chinese prompts, keyboard and touch interaction, focus handling, reduced-motion support and light and dark modes.
- **Keep control of the sign-in.** The form sends its credentials to your login endpoint. Kestrel gates that endpoint with a server-validated ticket while your application owns identity checks, sessions and the user journey.

Kestrel’s Aperture K mark appears in the widget beside the localized “Security check” title. Theme the surrounding surface and customize the title to fit your application. See [theming](docs/THEMING.md).

**What ships here**

`@hzaeonai/kestrel-vue3` is the Apache-2.0 browser SDK for Vue 3.2+, with TypeScript declarations, ESM and UMD bundles, one stylesheet and Vue as its only runtime peer. To run a protected flow, obtain and configure the separately licensed, self-hosted Kestrel backend. The integration below embeds its Spring Boot Starter in the business application.

## Screenshots

Six challenge families, plus the states users see after verification succeeds or needs another attempt. Select any image to view it at full size.

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-slider.png"><img src="docs/screenshots/en/widget-slider.png" alt="Drag the piece into the cutout." /></a>
      <br /><strong>Slider · SLIDER</strong><br />Drag the piece into the cutout.
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-rotate.png"><img src="docs/screenshots/en/widget-rotate.png" alt="Turn the inner image until it aligns with the background." /></a>
      <br /><strong>Rotate · ROTATE</strong><br />Turn the inner image until it aligns with the background.
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-icon-pick.png"><img src="docs/screenshots/en/widget-icon-pick.png" alt="Pick the smallest triangle among flat shapes." /></a>
      <br /><strong>Icon pick · ICON_PICK</strong><br />Pick the smallest triangle among flat shapes.
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-solid-pick.png"><img src="docs/screenshots/en/widget-solid-pick.png" alt="Pick the smallest cone among 3D shapes." /></a>
      <br /><strong>Solid pick · SOLID_PICK</strong><br />Pick the smallest cone among 3D shapes.
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-pair.png"><img src="docs/screenshots/en/widget-pair.png" alt="Select the two identical shapes." /></a>
      <br /><strong>Pair match · ICON_PAIR</strong><br />Select the two identical shapes.
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-count.png"><img src="docs/screenshots/en/widget-count.png" alt="Count the target shapes and pick the matching number." /></a>
      <br /><strong>Shape count · SHAPE_COUNT</strong><br />Count the target shapes and pick the matching number.
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-success.png"><img src="docs/screenshots/en/widget-success.png" alt="The widget confirms verification and the app receives a ticket." /></a>
      <br /><strong>Verification passed</strong><br />The widget confirms verification and the app receives a ticket.
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/en/widget-error.png"><img src="docs/screenshots/en/widget-error.png" alt="The widget shows a localized message and a retry control." /></a>
      <br /><strong>Verification blocked</strong><br />The widget shows a localized message and a retry control.
    </td>
  </tr>
</table>

## Supported challenge types

| Type id       | Name             | Interaction                 | What the user does                                                      | Answer submitted                                                    |
| ------------- | ---------------- | --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `SLIDER`      | Slider puzzle    | `slide`                     | Drag the puzzle piece until it fits the gap.                            | `{ kind: 'slide', x }`                                              |
| `ICON_PICK`   | Icon pick        | `click` or `sequence-click` | Click the requested 2D icon, or click all requested icons in order.     | `{ kind: 'click', points }` or `{ kind: 'sequence-click', points }` |
| `SOLID_PICK`  | Solid pick       | `click` or `sequence-click` | Click the requested 3D shape, or click all requested shapes in order.   | `{ kind: 'click', points }` or `{ kind: 'sequence-click', points }` |
| `ROTATE`      | Rotate to align  | `rotate`                    | Rotate the inner disc clockwise until it lines up with the background.  | `{ kind: 'rotate', angle }`                                         |
| `ICON_PAIR`   | Pair match       | `pair-click`                | Click the two identical shapes, in either order.                        | `{ kind: 'click', points: [p1, p2] }`                               |
| `SHAPE_COUNT` | Count and choose | `number`                    | Count the target shapes, then choose the matching number on the keypad. | `{ kind: 'number', value }`                                         |

The server response never contains target coordinates, answers or tolerances. The
SDK validates the response shape, renders it, and submits only the user's answer
and `track.v1` telemetry. Exact wire shapes are in
[docs/PROTOCOL.md](docs/PROTOCOL.md).

### Challenge interactions

- **Slider (`SLIDER` / `slide`).** Drag the 48px handle across the track; the
  piece follows `progress × maxSlide`. Releasing below 2% snaps back without
  submitting. The answer is `x = round(progress × 10000)`. Keyboard: `←` / `→`
  move 1% (Shift: 2%), `Home` / `End` jump to the ends, `Enter` / `Space` submit.
- **Icon pick and solid pick (`ICON_PICK`, `SOLID_PICK` / `click`,
  `sequence-click`).** Click the matching spot on the canvas. A single-pick recipe
  submits after about 180 ms; an ordered recipe collects `params.maxClicks` picks
  (default 3) and submits them in order. `Clear` removes the picks before
  submission. Keyboard: arrow keys move the target (Shift is faster),
  `Enter` / `Space` confirm.
- **Rotate (`ROTATE` / `rotate`).** Drag the inner disc. Rotation accumulates
  clockwise from pointer movement around the canvas centre; a drag must turn at
  least 2° before release submits an integer angle `0..359`. Keyboard: `←` / `→`
  turn 2° (Shift: 10°), `Home` resets to 0°, `Enter` / `Space` submit.
- **Pair (`ICON_PAIR` / `pair-click`).** Select exactly two identical shapes;
  the second pick submits after about 160 ms in click order. The answer reuses
  the click shape with two points. `Clear` removes both markers before
  submission. Keyboard: arrow keys move the target, `Enter` / `Space` place each
  pick.
- **Count (`SHAPE_COUNT` / `number`).** The keypad renders `1..params.maxValue`
  (default 8, clamped to 1–10). Choosing a key submits `{ kind: 'number', value }`
  immediately; the pad contains native buttons and works with standard keyboard
  activation. Each key activation also records one click sample, using the
  activated key's centre for keyboard activation, so `full` and `minimal`
  submissions carry a click and positive `durationMs`. `off` records neither.

Prompt text is live-announced with `aria-live="polite"`. Slide and rotate use
`role="slider"` with localized value text; click, sequence and pair canvases
provide an arrow-key target cursor; the number pad is a labelled group. The
inline card is a labelled `region`; the modal is a `dialog` with
`aria-modal="true"`, initial focus, a Tab loop, Escape to close, backdrop click,
body scroll lock and focus restoration. Errors use `role="alert"`. Reduced-motion
users get the same interactions with animations collapsed. See
[docs/API.md](docs/API.md#accessibility) and [docs/THEMING.md](docs/THEMING.md).

## Install

In a Vue 3.2+ application, install the SDK from [npm](https://www.npmjs.com/package/@hzaeonai/kestrel-vue3).

```bash
npm install @hzaeonai/kestrel-vue3@2.0.0
```

These examples target the npm release above. If your environment cannot reach the public registry, use the matching delivery tarball. To build from a checkout with Node.js 20+, run `npm ci` and `npm pack` in the repository root. Use the package name and version in that checkout’s `package.json` and the filename printed by `npm pack`.

For ESM, import the component from `@hzaeonai/kestrel-vue3` and the stylesheet from `@hzaeonai/kestrel-vue3/style.css`. For script tags, load Vue 3.2+ first, then `dist/kestrel-vue3.umd.cjs` and `dist/style.css`. The UMD component is available at `KestrelVue3.KestrelCaptcha`.

## Protect a sign-in

1. Expose the Starter’s verification routes at `/kestrel` and configure the `login` scene. Serve them on the same origin as the Vue app or proxy requests there.
2. Protect your `POST /api/login` handler with `@KestrelProtected("login")`. Let the handler authenticate the credentials, establish the session and return a 2xx status on success. This example assumes the backend establishes a cookie-backed session. If your API returns a token, handle it in the success branch using your existing session logic.
3. Use this as `App.vue` in an existing Vue 3 app. Sign in with a valid account. The page displays **Signed in.** after your endpoint accepts the ticket and credentials.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const ticket = ref('');
const busy = ref(false);
const status = ref('');
const canSubmit = computed(
  () => !busy.value && Boolean(ticket.value && captcha.value?.getTicket() === ticket.value),
);

function onVerified({ ticket: value }: VerifiedEvent) {
  ticket.value = value;
}

async function signIn() {
  if (!canSubmit.value) return;
  const submittedTicket = ticket.value;
  ticket.value = '';
  busy.value = true;
  status.value = '';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': submittedTicket,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    if (!response.ok) throw new Error('Sign-in failed');
    password.value = '';
    status.value = 'Signed in.';
  } catch {
    status.value = 'Sign-in failed. Complete the security check and try again.';
  } finally {
    await captcha.value?.reset();
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="signIn">
    <label>Username <input v-model="username" autocomplete="username" required /></label>
    <label>
      Password
      <input v-model="password" type="password" autocomplete="current-password" required />
    </label>
    <KestrelCaptcha
      ref="captcha"
      api-base="/kestrel"
      scene="login"
      locale="en-US"
      @verified="onVerified"
    />
    <button :disabled="!canSubmit" type="submit">Sign in</button>
    <p role="status">{{ status }}</p>
  </form>
</template>
```

This example uses the default single-use ticket. It clears the submitted ticket and refreshes the widget after each attempt. For a runnable Vite project with a preconfigured development proxy and a language switcher, see [the quickstart example](examples/README.md). For a check shown only when the user submits the form, see [modal login](docs/LOGIN_PATTERNS.md).

### Pick an inline or modal check

| Place verification | When it fits                                                                   | How to wire it                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inline             | Sign-in or sign-up where users should see the security check next to the form. | Mount the component beside the fields. Enable submit once `verified` returns a ticket.                                                                                 |
| After submit       | Sensitive actions or compact forms where verification should appear on demand. | Mount with `mode="modal"`, call `open()` after validating the form, and submit credentials only when `verified` fires. Handle `closed` to return the user to the form. |

See [login patterns](docs/LOGIN_PATTERNS.md) for complete modal code and where to place verification with Passkeys, MFA or SSO.

## How the integration works

<p align="center">
  <a href="docs/diagrams/en/backend-contract.png"><img src="docs/diagrams/en/backend-contract.png" alt="Protected sign-in sequence between the Vue app and the business Spring Boot app, with ticket verification inside the business process" /></a>
</p>

1. The SDK calls `POST /kestrel/v1/challenge`. An `ALLOW` response already contains a ticket. If the server returns `CHALLENGE`, the SDK renders it and submits the answer to `POST /kestrel/v1/verify`. A `PASS` response contains the ticket. A blocked or unsuccessful attempt yields no usable ticket.
2. Both successful paths emit `verified` with `{ ticket, expiresIn }`. The Vue form sends the credentials and the ticket in `X-Kestrel-Ticket` to its own login endpoint.
3. In that Spring Boot process, the Starter validates and consumes the ticket for the protected scene before the handler checks credentials. The business endpoint owns the login response and session.

### Ticket lifetime and retry

The Spring Boot Starter reads `X-Kestrel-Ticket`. Each ticket is short-lived and tied to the `scene` used to request verification. `@KestrelProtected` defaults to `retryableAttempts=1`. Direct calls to `KestrelVerifier.verifyTicket` always consume the ticket once.

| Your login endpoint returns                                                                      | What the form should do                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `2xx`                                                                                            | Discard the ticket and use the application's login result.                                                                                                              |
| Final `401`, unexpired ticket and `X-Kestrel-Ticket-Retry-Remaining > 0`                         | If the handler explicitly allows retries, keep the ticket and focus the password field. A budget of 3 allows three requests total, with remaining counts `2`, `1`, `0`. |
| `401` with zero/missing/invalid budget, `403`, `429`, other errors or an unknown network outcome | Discard the ticket and call `reset()` before another attempt. Respect the backend's rate limits.                                                                        |

If the login endpoint is cross-origin, expose the retry response header via `Access-Control-Expose-Headers`. The backend enforces expiry and remaining attempts. The Vue form above uses the single-use default. The [full example](examples/vue-quickstart/src/App.vue) handles the optional retry header, and the [wire protocol](docs/PROTOCOL.md) documents response shapes.

## Security model

Kestrel adds a server-enforced human verification step before an application processes a sign-in or other sensitive action. In this integration the protected route rejects a missing, expired, consumed or mismatched ticket before the login handler runs.

- **Server-owned verification.** The server issues the challenge, checks the answer and makes the risk decision. The browser receives presentation data and later an opaque, short-lived ticket.
- **Ticket enforcement.** The Starter verifies the scene and consumes the ticket atomically in the business process. The default is single-use. Explicit retries follow the rules above. Keep tickets in memory until submission and exclude them from logs and analytics.
- **Safe challenge rendering.** The SDK validates the response and accepts canonical embedded PNG, JPEG and WebP data URLs of at most 2,000,000 characters per image. Images are rendered through validated bindings. Arbitrary image URLs, SVG, HTML and invalid encodings are rejected.
- **Limited data collection.** Browser signals and interaction samples go to the configured verification origin. The SDK supports reduced or disabled telemetry and does not read credentials, form fields or stored user data.
- **Deployment responsibilities.** Serve the frontend and protected routes over HTTPS. Apply the same authorization, rate limiting, CSRF protection and session policy you use for other business routes. If you allow cross-origin verification, restrict allowed origins and align your CSP `connect-src` and `img-src` with the integration.

Evidence in this repository includes [protocol tests](tests/protocol-client.test.ts), [component security and privacy tests](tests/components/security-telemetry.test.ts) and the [Chrome browser suite](scripts/browser-smoke.mjs). They cover response validation, image allowlisting and disabled telemetry. Backend policy, ticket storage and production deployment are evaluated separately. See [Security reporting](SECURITY.md) and [CSP and cross-origin setup](docs/INTEGRATION.md#content-security-policy-and-cross-origin-notes).

## Telemetry and privacy

`/v1/verify` sends one `telemetry` object with `schema: 'track.v1'`:

| Field         | Contents                                                                                                 | Limits                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `privacyMode` | Present only for `telemetryLevel="off"`, with the value `'off'`.                                         | Absent from `full` and `minimal` payloads.                                                                                                              |
| `durationMs`  | Milliseconds from the first interaction to submission.                                                   | Rounded, non-negative. `0` only when no interaction was recorded or telemetry is `off`; an immediate keyboard submission still carries at least `1` ms. |
| `pointer`     | `{ x, y, t }` samples relative to the canvas in `0..1`; `t` is milliseconds since the first interaction. | Evenly down-sampled to at most **256** points, keeping the first and last.                                                                              |
| `clicks`      | `{ x, y, t, n }` samples relative to the canvas; `n` is a one-based click index.                         | Only the latest **32** are kept.                                                                                                                        |
| `signals`     | Environment signals, described below.                                                                    | `minimal` keeps three fields; `off` sends `{}`.                                                                                                         |
| `locale`      | Normalized `zh-CN` or `en-US` for the attempt.                                                           | —                                                                                                                                                       |

`full` signals include `webdriver`, `languages`, `language`, `platform`,
`timezone`, `hardwareConcurrency`, `deviceMemory`, `touchPoints`, `screen { w, h }`,
`viewport { w, h }`, `devicePixelRatio` and `cookieEnabled` when the browser
exposes them. `telemetryLevel="minimal"` sends only `webdriver`, `language` and
`timezone`. In `full` mode only, `signals` may also include `automationHints`: a
short list of fixed helper categories detected from a bounded set of
browser global helper names; raw values and property contents are never read.
These hints are optional, forgeable; they are a supplemental risk hint, not proof that a visitor is a
bot. `minimal` and `off` omit `automationHints`. The same signal shape is also
included in the challenge request.

`telemetryLevel="off"` is an explicit privacy opt-out. The SDK does not read
`navigator`, `screen`, `window` or `Intl`, does not buffer pointer or click
samples, and does not start the interaction clock. The challenge request sends
`client.signals: {}`, no `automationHints`, and the fixed placeholder
`client.timezone: "UTC"` (the normalized locale is still sent). Verify telemetry
keeps the `track.v1` envelope with top-level `privacyMode: 'off'`,
`durationMs: 0`, `pointer: []`, `clicks: []`, `signals: {}` and `locale`;
challenge requests never include `privacyMode`. The server recognises the
marker so absent behavioural evidence alone does not block verification, but
answer validation, rate limits, license checks and other risk signals still
apply. `privacyMode` is client-supplied and forgeable, and `off` cannot report
`webdriver` or automation hints. It only reduces behavioural evidence — it is
not authentication.

In `full` and `minimal` modes the SDK reads only the values listed above (from
`navigator`, `screen`, `window`, the fixed automation-helper presence check,
`Intl` and `performance`). It does **not** read form fields, input values, page
text, storage contents, cookies or any third-party state, and it makes no calls
to analytics, fonts, CDNs or other origins. Requests go only to `apiBase`.
Challenge images must be embedded PNG/JPEG/WebP Base64 data URLs that pass the
strict allowlist; see [docs/PROTOCOL.md](docs/PROTOCOL.md#sdk-side-response-validation).
`headers` exists for integration needs such as an authorization or CSRF header;
do not place secrets in a browser bundle.

Browser signals and telemetry (including `privacyMode`) are attacker-controlled.
They are risk features, never authentication credentials. Limits are enforced by
the SDK and re-checked by the server; see
[docs/PROTOCOL.md](docs/PROTOCOL.md#telemetry-trackv1).

## Component API

### Props

| Prop               | Type                           | Default    | Description                                                                                                                                                                                                                                                                                       |
| ------------------ | ------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiBase`          | `string`                       | `''`       | Kestrel API prefix such as `/kestrel`. Trailing slashes are removed. With `''`, requests go to same-origin `/v1/challenge` and `/v1/verify`.                                                                                                                                                      |
| `scene`            | `string`                       | `'login'`  | Business scene sent with the challenge and bound to the ticket. Use the same value on the backend.                                                                                                                                                                                                |
| `siteKey`          | `string`                       | —          | Optional site identifier, sent only when provided.                                                                                                                                                                                                                                                |
| `theme`            | `string`                       | —          | Optional server-side visual theme id, sent only when provided. This is not the SDK's CSS theme; use CSS variables for that.                                                                                                                                                                       |
| `locale`           | `string`                       | `'zh-CN'`  | UI copy and prompt language. `en` / `en-*` normalize to `en-US`; Chinese and any other tag normalize to `zh-CN`. The normalized value is sent as `locale` and `client.language`.                                                                                                                  |
| `title`            | `string`                       | localized  | Overrides the localized secondary card title when non-empty (`安全验证` / `Security check` by default). The Aperture K rule/wordmark header stays; the title is not translated automatically.                                                                                                     |
| `mode`             | `'inline' \| 'modal'`          | `'inline'` | Embedded card, or a centered dialog opened with `open()` and dismissed with `close()`.                                                                                                                                                                                                            |
| `appearance`       | `'light' \| 'dark'`            | `'light'`  | Light or dark `--kst-*` token set. Sets `data-appearance` on the root.                                                                                                                                                                                                                            |
| `preferredType`    | `ChallengeType`                | —          | Lab/test hint, sent only when provided. The server considers it only when its operator policy allows preference for that scene (for example the exact `demo` scene of a lab) and an eligible recipe exists; it never overrides risk or server policy. Omit it from production login/action flows. |
| `preferredRecipe`  | `string`                       | —          | Lab/test recipe hint, sent only when provided. Subject to the same scene/eligibility rules as `preferredType`; omit from production login/action flows.                                                                                                                                           |
| `telemetryLevel`   | `'full' \| 'minimal' \| 'off'` | `'full'`   | `minimal` keeps only `webdriver`, `language` and `timezone` in the signal object; pointer and click samples are still sent. `off` reads no environment signals or samples and sends `privacyMode: 'off'` on verify.                                                                               |
| `requestTimeoutMs` | `number`                       | `30000`    | Timeout in milliseconds for each challenge and verify request. Valid range `1000..120000` inclusive; other values fall back to `30000`. Direct `postJson`/endpoint helpers use `normalizePostJsonTimeoutMs`: the same range, with an omitted or invalid `timeoutMs` falling back to `15000`.      |
| `autoLoad`         | `boolean`                      | `true`     | `false` shows a start button first. In modal mode the challenge loads when `open()` is called.                                                                                                                                                                                                    |
| `headers`          | `Record<string, string>`       | —          | Extra headers merged over the default `Accept` / `Content-Type` headers. Never put secrets in a browser bundle.                                                                                                                                                                                   |

Request defaults: `POST`, JSON, `Accept: application/json`,
`Content-Type: application/json`, `credentials: 'same-origin'`, `cache: 'no-store'`,
and the normalized `requestTimeoutMs` (default 30,000 ms) passed to both
endpoints. Direct `postJson` / request-helper calls validate `timeoutMs` with
`normalizePostJsonTimeoutMs`; an omitted or invalid value falls back to
15,000 ms. Request-affecting prop changes
(`apiBase`, `scene`, `siteKey`, `theme`, `locale`, `preferredType`,
`preferredRecipe`, `telemetryLevel`, `requestTimeoutMs`, `autoLoad`, `headers`)
abort in-flight work, reset state, and reload when `autoLoad` is enabled.

### Events

| Event      | Payload                                                                                               | Emitted when                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verified` | `{ ticket: string; expiresIn: number; challengeId?: string; type?: ChallengeType }`                   | `/v1/verify` returned `PASS`, or `/v1/challenge` returned `ALLOW`. `ALLOW` has no `challengeId` or `type`.                                                          |
| `failed`   | `{ code: string; message: string }`                                                                   | A structured rejection: mismatch, expiry, risk block, rate limit, license error, invalid request, server error or local challenge expiry. The message is localized. |
| `error`    | `{ code: string; message: string }`                                                                   | A transport problem: network failure, timeout or malformed response. The message is localized.                                                                      |
| `loaded`   | `{ challengeId: string; type: ChallengeType; interaction: InteractionKind; prompt: ChallengePrompt }` | A challenge has been validated and is interactive.                                                                                                                  |
| `closed`   | —                                                                                                     | A modal was closed by the close button, backdrop, Escape or `close()`.                                                                                              |

`failed` and `error` are mutually exclusive. `verified` carries the raw ticket;
store it only long enough to make the protected request. The SDK never logs
tickets or answers.

### Exposed methods

| Member      | Signature                   | Description                                                                                                                     |
| ----------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `refresh`   | `() => Promise<void>`       | Clear the ticket, answer and error, then load a new challenge.                                                                  |
| `reset`     | `() => Promise<void>`       | Same as `refresh`. Call after the server's retry budget is exhausted or a failure rejects the ticket; see the backend contract. |
| `open`      | `() => void`                | Modal only: show the dialog and load a challenge when idle, in error or blocked.                                                |
| `close`     | `() => void`                | Modal only: close the dialog. Ignored while verifying; emits `closed` and restores focus.                                       |
| `getState`  | `() => KestrelCaptchaState` | Snapshot of `{ status, challengeId, type, interaction, prompt, ticket, expiresIn, secondsRemaining, error, answer }`.           |
| `getTicket` | `() => string \| null`      | The current ticket after `success`, otherwise `null`.                                                                           |

```ts
const state = captcha.value?.getState();
// state?.status: 'idle' | 'loading' | 'ready' | 'verifying' | 'success' | 'error' | 'blocked'
```

The root element also exposes `data-state`, `data-kestrel-ready`, `data-locale`,
`data-mode`, `data-appearance`, `data-interaction` and `data-challenge-type`.
The full type surface is documented in [docs/API.md](docs/API.md).

### TypeScript usage

The package is written in strict TypeScript and ships declarations for the
component, props, events, state and protocol types. Use the exposed interface for template refs, as in the login example. Type event handlers with the matching payload:

```ts
import { type VerifiedEvent, type FailedEvent } from '@hzaeonai/kestrel-vue3';

function ticketLifetime(event: VerifiedEvent) {
  return event.expiresIn;
}

function onFailed(event: FailedEvent) {
  console.warn(event.code, event.message);
}
```

Other exported types include `KestrelCaptchaProps`, `KestrelCaptchaState`,
`CaptchaErrorEvent`, `LoadedEvent`, `TelemetryLevel`, `TelemetryInput`,
`VerifyTelemetryInput`, `ClickSampleEventLike`, `ChallengeData`, `AllowData`,
`ChallengeResponse`, `ChallengeRequest`, `ChallengeParams`, `CaptchaAnswer`,
`Telemetry`, `VerifyRequest`, `ApiErrorPayload` and `KestrelRequestError`.
Exported constants include `SDK_VERSION`, `API_VERSION`,
`DEFAULT_REQUEST_TIMEOUT_MS`, `MIN_REQUEST_TIMEOUT_MS`,
`MAX_REQUEST_TIMEOUT_MS`, `TELEMETRY_LEVELS`, `OFF_TELEMETRY_TIMEZONE` and
`MAX_IMAGE_DATA_URL_LENGTH`. Pure helpers such as `buildChallengeRequest`,
`parseChallengeResponse`, `parseImageDataUrl`, `isCaptchaAnswer`,
`serializeAnswer`, `normalizeRequestTimeoutMs`, `normalizePostJsonTimeoutMs`, `normalizeTelemetryLevel`,
`buildVerifyTelemetry`, `resolveClickSamplePoint`, `normalizeLocale` and
`collectSignals` are exported for tests and custom integrations;
[docs/API.md](docs/API.md) lists every export.

## States, errors and auto-refresh

| Situation                                                                                                                 | State                               | Event                                   | Automatically loads a new challenge?                 |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Wrong answer (`KESTREL_MISMATCH`)                                                                                         | `error`                             | `failed`                                | Yes, after a random 900–1400 ms                      |
| Challenge expired (`KESTREL_EXPIRED`), including local countdown expiry                                                   | `error`                             | `failed`                                | Yes, after a random 900–1400 ms                      |
| Risk blocked, rate limited or invalid license (`KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED`, `KESTREL_LICENSE_INVALID`) | `blocked`                           | `failed`                                | No — explicit retry only                             |
| Other structured rejection (for example `KESTREL_BAD_REQUEST`, `KESTREL_INTERNAL`, unknown server code)                   | `error`                             | `failed`                                | No                                                   |
| Network error, timeout or malformed response (`KESTREL_NETWORK_ERROR`, `KESTREL_TIMEOUT`, `KESTREL_BAD_RESPONSE`)         | `error`                             | `error`                                 | No                                                   |
| Request aborted by a newer load, prop change, close or unmount (`KESTREL_ABORTED`)                                        | Set by the action that cancelled it | None — the cancelled request is ignored | n/a — stale responses are discarded                  |
| `PASS` or `ALLOW`                                                                                                         | `success`                           | `verified`                              | n/a — stays until `reset()` / `refresh()` or remount |

While an automatic refresh is pending, the old challenge stays visible and
locked and a localized "loading a new challenge" message is shown. A manual
retry button appears for the other states. `success` never advances by itself.
Every load and verify carries an increasing epoch and an `AbortController`, so
stale responses and cancelled requests are discarded.

`failed`/`error` messages are localized by code. The SDK deliberately never
renders unknown server diagnostics: a Chinese card cannot be polluted by an
English server message. See [docs/FAQ.md](docs/FAQ.md#errors-and-refreshing) for
troubleshooting.

## Theming and language

### Appearance and styles

Import `@hzaeonai/kestrel-vue3/style.css` once. All styles are scoped under
`.kestrel-captcha` and resolve from `--kst-*` custom properties declared on the
root. Override them from a wrapper selector loaded after the SDK stylesheet:

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-card-radius: 16px;
}
```

Some rules also read legacy aliases such as `--kst-cobalt` and the
`--kst-handle-*` group; [docs/THEMING.md](docs/THEMING.md#a-coherent-brand-override)
shows a complete brand override for light and dark.

| Token                                                                     | Light default                                                                                                                                 | Used for                            |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `--kst-card-bg`                                                           | `#ffffff`                                                                                                                                     | Card surface                        |
| `--kst-text` / `--kst-text-2` / `--kst-text-3`                            | `#101828` / `#475467` / `#667085`                                                                                                             | Primary, secondary and muted text   |
| `--kst-border` / `--kst-border-strong`                                    | `#e4e7ec` / `#d0d5dd`                                                                                                                         | Hairlines and stronger borders      |
| `--kst-primary-bg` / `--kst-primary-hover-bg` / `--kst-primary-active-bg` | `#2563eb` / `#1d4ed8` / `#1e40af`                                                                                                             | Primary actions                     |
| `--kst-primary-soft` / `--kst-primary-border`                             | `#eff4ff` / `#bfd0ff`                                                                                                                         | Tinted states                       |
| `--kst-cobalt`                                                            | `#2563eb`                                                                                                                                     | Slider fill and some legacy aliases |
| `--kst-focus` / `--kst-focus-ring`                                        | `#2563eb` / `0 0 0 4px rgba(37, 99, 235, 0.16)`                                                                                               | Focus outline and halo              |
| `--kst-success` / `--kst-danger` / `--kst-warning`                        | `#079455` / `#d92d20` / `#dc6803`                                                                                                             | Status colours                      |
| `--kst-shadow`                                                            | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)`                                                                         | Card shadow                         |
| `--kst-card-radius` / `--kst-canvas-radius` / `--kst-control-radius`      | `14px` / `10px` / `10px`                                                                                                                      | Shape                               |
| `--kst-font`                                                              | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | Type stack                          |

`appearance="dark"` switches the same token names to a slate/navy palette (for
example `--kst-card-bg: #101828`, `--kst-text: #f2f4f7`,
`--kst-primary-bg: #2e90fa`). The SDK does not follow
`prefers-color-scheme` automatically; bind `appearance` from your own preference
if you want that. It does honour `prefers-reduced-motion: reduce` by collapsing
animations and transitions.

Stable hooks include `.kestrel-captcha`, `.k-card`, `.k-canvas`,
`.k-slider-handle`, `.k-number-key[data-value]`, `.k-clear-btn`, `.k-success`
and `.k-error-panel`. Treat these classes and the `data-*` attributes as the
public styling/testing surface; everything else is internal. The complete token
tables (light and dark), class inventory and sizing notes are in
[docs/THEMING.md](docs/THEMING.md). Fonts are never downloaded: Geist and
Kestrel Sans SC are used only if your page already provides them; otherwise the
stack falls back to system fonts.

### Localization

The widget ships exactly two locales:

- `zh-CN` — the default.
- `en-US` — selected by `en`, `en-*`, `EN`, `en_US` and similar tags
  (case-insensitive, `_` accepted). Any other tag falls back to `zh-CN`.

`locale` drives the card title, buttons, hints, progress text, countdown,
readouts, success/error copy and every `aria-label`/`title`. The normalized value
is sent as the request `locale` and as `client.language`, so the server's prompt
uses the same language. The SDK does not change your page's
`document.documentElement.lang`; set that yourself. Changing `locale` discards
the current challenge, ticket and timer and loads a new challenge in the new
language. In the [example app](examples/vue-quickstart/src/App.vue) a locale
switcher updates the component and the page language together.

`title` is an explicit override and is not translated by the SDK. Server
`prompt.text` is used as received. Error copy for known protocol codes and
common HTTP statuses comes from the SDK dictionary, not from the server message.
The full dictionaries and helpers (`normalizeLocale`, `getCopy`,
`getErrorMessage`, `formatCopy`, `CAPTCHA_COPY`) are in
[docs/API.md](docs/API.md#localization-helpers).

## Runtime cost

The 2.0.0 production build emits about **21.85 kB of gzip-compressed ESM** plus **4.74 kB of CSS** (Vite build output). The figures exclude Vue, your app and the challenge images returned by the server.

The direct `ALLOW` path completes with one verification request. The challenge path adds one verify request after the user responds. Both paths then use the same business request, with in-process ticket validation in the Spring Boot setup shown above.

## Browser support and SSR

The package targets modern evergreen browsers with native ES2020, Pointer
Events, `AbortController` and `fetch`: current Chrome, Edge, Firefox and Safari
on desktop and mobile. Internet Explorer 11 is not supported. The SDK uses
Pointer Events for drag and touch, so older embedded webviews without them are
not supported. The automated suite includes Node unit tests, jsdom component
tests, a real-Chrome Playwright browser suite (11 scenarios / 375 assertions:
keypad sampling, `off` privacy, blocked image URLs, modal focus/Escape/scroll,
responsive layouts and timeout) and axe-core WCAG 2 A/AA audits of three light
states (0 violations recorded for the release). See [CONTRIBUTING.md](CONTRIBUTING.md) for
the configured checks. Automated checks do not replace testing your target
browser/assistive-technology matrix; Firefox/Safari and dark-theme axe states
are not covered by this suite.

**SSR** the component is browser-only in practice. It uses `Teleport`, pointer
measurement and per-instance random IDs, so server-rendered markup should not be
hydrated as-is. In Nuxt or any Vue SSR setup, render it inside a client-only
boundary (`<ClientOnly>` in Nuxt) or register it from a client-only plugin. See
[docs/INTEGRATION.md](docs/INTEGRATION.md#nuxt-and-ssr) for both patterns. A UMD
build is available for pages that use a global `Vue` 3.2+ build instead of a
bundler.

## Development and testing

Run the SDK checks from the repository root.

```bash
npm ci
npm run lint
npm run format:check
npm run test:coverage
npm run build
npm run test:browser -- --require-chrome
npm pack
```

The unit and component suite has **175 tests across 15 files**. Browser checks cover **11 Chrome scenarios with 375 assertions**, including keyboard operation, modal focus, responsive layout, privacy settings and response validation. Three light-theme states are checked with axe-core WCAG 2 A/AA rules. These checks are Chrome-specific. For the exact CI matrix, coverage gates and contribution workflow, see [CI](.github/workflows/ci.yml) and [Contributing](CONTRIBUTING.md).

## Repository layout

```text
kestrel-sdk/                public SDK repository · Apache-2.0
├─ .github/                 CI, issue forms and pull-request template
├─ docs/                    English developer guides
│  ├─ zh-CN/                Chinese mirrors of the guides
│  ├─ screenshots/          widget screenshots (en, zh-CN)
│  └─ diagrams/             generated backend-contract diagrams (en, zh-CN)
├─ examples/                Vue quickstart and bilingual guides
│  ├─ vue-quickstart/       Vite + Vue 3 login example
│  ├─ README.md             how to run the example
│  └─ README.zh-CN.md       Chinese example guide
├─ scripts/                 built-output checks
├─ src/                     Vue components, protocol client, i18n, telemetry, styles
├─ tests/                   Vitest unit tests
├─ package.json             package metadata, scripts and exports
├─ package-lock.json        locked development dependencies
├─ vite.config.ts           ESM + UMD library build and Vitest configuration
├─ tsconfig.json            strict TypeScript configuration
├─ tsconfig.build.json      build-only TypeScript configuration
├─ CHANGELOG.md             release history
├─ CODE_OF_CONDUCT.md       community expectations
├─ CONTRIBUTING.md          contribution workflow
├─ LICENSE                  Apache License 2.0
├─ NOTICE                   trademark and bundled-asset notes
├─ README.md                this file
├─ README.zh-CN.md          Chinese README
├─ SECURITY.md              private vulnerability reporting
└─ SUPPORT.md               support routes
```

The SDK is Apache-2.0 and client-only. The Kestrel server, admin console, risk
engine and commercial docs are separate and are not part of this repository.

## Documentation

| Document                                         | Read it for                                                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| [docs/API.md](docs/API.md)                       | Complete props, events, exposed methods, types, exports and accessibility notes                                       |
| [docs/INTEGRATION.md](docs/INTEGRATION.md)       | Vanilla and Vue 3 setup, login flow, backend example, modal mode, theming, locale and Nuxt/SSR                        |
| [docs/LOGIN_PATTERNS.md](docs/LOGIN_PATTERNS.md) | Inline vs submit-then-modal flows, Passkey/MFA/SSO and sensitive-action patterns, ticket retry boundaries             |
| [docs/THEMING.md](docs/THEMING.md)               | Every `--kst-*` token (light and dark), class hooks, sizing, motion and screenshot notes                              |
| [docs/PROTOCOL.md](docs/PROTOCOL.md)             | `/v1` request and response shapes, `track.v1` telemetry, error codes, tickets, samples and versioning                 |
| [docs/FAQ.md](docs/FAQ.md)                       | CORS, mixed content, loading failures, 403/429, locale, Vue/SSR, telemetry off, image URLs, timeouts and ticket reuse |
| [docs/ROADMAP.md](docs/ROADMAP.md)               | Non-binding ideas for future releases                                                                                 |
| [docs/README.md](docs/README.md)                 | Documentation index                                                                                                   |
| [examples/README.md](examples/README.md)         | Running the Vite + Vue example                                                                                        |
| [CHANGELOG.md](CHANGELOG.md)                     | Release history                                                                                                       |
| [CONTRIBUTING.md](CONTRIBUTING.md)               | Development workflow and review checklist                                                                             |
| [SECURITY.md](SECURITY.md)                       | How to report a vulnerability privately                                                                               |
| [SUPPORT.md](SUPPORT.md)                         | Support routes and what to include in a report                                                                        |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)         | Community expectations                                                                                                |
| [NOTICE](NOTICE)                                 | Trademarks and bundled assets                                                                                         |
| [LICENSE](LICENSE)                               | Apache License 2.0                                                                                                    |

Chinese documentation: [README.zh-CN.md](README.zh-CN.md) and
[docs/zh-CN/README.md](docs/zh-CN/README.md).

Issues and pull requests are welcome. See [Contributing](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately through [Security](SECURITY.md).

## License

The Vue 3 SDK is released under the [Apache License 2.0](LICENSE). The self-hosted Kestrel backend, risk policy, challenge generation and ticket storage are part of a separately licensed commercial product. The Kestrel and Kestrel 锐识 names and the Aperture K logo are trademarks. See [NOTICE](NOTICE) for attribution and permitted use.
