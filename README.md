<div align="center">
  <p><strong>English</strong> | <a href="README.zh-CN.md">简体中文</a></p>
  <h1>Kestrel Vue 3 SDK</h1>
  <p><strong>Risk-adaptive human verification for Vue 3</strong> — one typed component that renders server-issued challenges, collects bounded interaction telemetry, and hands your backend a short-lived ticket that is single-use by default or has a server-configured, bounded retry budget.</p>
  <h3>Versions &amp; compatibility</h3>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-2563EB.svg" alt="License: Apache-2.0"></a>&nbsp;
    <a href="#installation"><img src="https://img.shields.io/badge/Vue-3.2%2B-42B883.svg" alt="Vue 3.2+"></a>&nbsp;
    <a href="#typescript-usage"><img src="https://img.shields.io/badge/TypeScript-typed-3178C6.svg" alt="TypeScript typed"></a>&nbsp;
    <a href="#features"><img src="https://img.shields.io/badge/runtime%20deps-0-111827.svg" alt="Runtime dependencies: 0"></a>&nbsp;
    <a href="#development-and-testing"><img src="https://img.shields.io/badge/tests-175%20passing-079455.svg" alt="Tests: 175 passing"></a>
  </p>
  <p>
    <a href="docs/screenshots/en/sdk-banner.png"><img src="docs/screenshots/en/sdk-banner.png" alt="Kestrel Vue 3 SDK — one component for six challenge types, strict zh-CN/en-US localization and accessible interactions"></a>
  </p>
</div>

> **This repository contains the open-source browser SDK only.** Challenge
> generation, answer verification, risk decisions, ticket consumption and
> licensing live in the Kestrel server, a separately licensed, self-hosted
> commercial product. It is not included here. The SDK is Apache-2.0.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-slider.png" width="420" alt="The Kestrel slider challenge with a puzzle piece over a photo and a blue drag handle." />
      <br />
      <sub><strong>Slider</strong> — drag the piece until it fits the gap.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-rotate.png" width="420" alt="The Kestrel rotate challenge with a circular inner photo disc." />
      <br />
      <sub><strong>Rotate</strong> — turn the inner disc until it lines up with the background.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-pair.png" width="420" alt="The Kestrel pair challenge with two selection markers on identical shapes." />
      <br />
      <sub><strong>Pair pick</strong> — select the two identical shapes.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-count.png" width="420" alt="The Kestrel counting challenge with a 4 by 2 number keypad." />
      <br />
      <sub><strong>Count</strong> — count the shapes and choose the matching number.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-success.png" width="420" alt="The Kestrel success state with a green check mark and a verified message." />
      <br />
      <sub><strong>Success</strong> — a short-lived ticket is ready for your backend.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/en/widget-error.png" width="420" alt="The Kestrel error state with a localized message and a retry button." />
      <br />
      <sub><strong>Error</strong> — a clear, localized message and an explicit retry.</sub>
    </td>
  </tr>
</table>

## Features

- **Six challenge families, one component.** `SLIDER`, `ICON_PICK`, `SOLID_PICK`,
  `ROTATE`, `ICON_PAIR` and `SHAPE_COUNT` cover slide, single pick, ordered pick,
  rotate, pair pick and number-pad interactions.
- **Server-driven and risk-adaptive.** The server decides whether to issue a
  challenge or silently allow the request, which type and recipe to use, and
  which images and prompt to return. The SDK renders exactly what it receives.
- **Strict image allowlist.** Challenge images must be embedded PNG, JPEG or
  WebP Base64 data URLs. The SDK validates MIME type, canonical Base64,
  whitespace/control characters and a per-image limit of 2,000,000 characters,
  normalizes `image/jpg` to `image/jpeg`, and rejects remote or protocol-relative
  URLs, `javascript:`, SVG/HTML, `data:text`, malformed and oversized values with
  a transport `KESTREL_BAD_RESPONSE`. Every `<img :src>` is bound to a validated
  `images` entry; there is no `v-html`.
- **Accessible by default.** Pointer, touch and keyboard operation, visible focus
  rings, ARIA roles and value text, polite live regions, modal focus trapping and
  `prefers-reduced-motion` support.
- **Consistent interaction evidence.** Pointer and click samples feed `track.v1`
  in `full`/`minimal`; every `SHAPE_COUNT` key activation records a click
  (keyboard activation uses the key centre), so a number-pad pick carries a
  click and positive `durationMs`. `off` sends neither.
- **Privacy controls with bounded telemetry.** `full` and `minimal` collect
  bounded pointer/click samples and environment signals. `off` reads no
  `navigator`, `screen`, `window` or `Intl` values, records no pointer, click or
  duration data, and sends empty signals with `privacyMode: 'off'` on verify.
  `privacyMode` is forgeable and only reduces behavioural evidence; answer,
  risk, rate-limit and license checks still apply. The SDK never reads form
  values, page text, storage contents or third-party state.
- **Localized end to end.** `zh-CN` and `en-US` dictionaries cover every visible
  string and accessible label. The normalized locale is also sent in the
  challenge request so the server prompt matches the card.
- **Aperture K identity.** The card header pairs the official Aperture K inline
  SVG with the lowercase `kestrel` wordmark (`kestrel 锐识` in Chinese) and a
  divider before the localized secondary title `安全验证` / `Security check`.
  The small footer repeats the Aperture K and wordmark. The page title is not
  part of the logo; setting `title` changes only that title.
- **Themeable and self-contained.** Light and dark token sets, overrideable
  `--kst-*` CSS variables and stable class hooks. No remote fonts, images, CDNs
  or runtime dependencies — Vue is the only peer.
- **Predictable lifecycle and configurable timeout.** `requestTimeoutMs`
  defaults to 30,000 ms for each challenge and verify request; valid values are
  1000–120000 ms and invalid values fall back to 30,000 ms. Direct `postJson`
  and endpoint helpers validate `timeoutMs` through the exported
  `normalizePostJsonTimeoutMs` — the same range, with an omitted or invalid
  value falling back to 15,000 ms. The component also has abort-on-change,
  auto-refresh for mismatch and expiry, and explicit retry states for risk,
  rate-limit, license and transport problems.
- **Typed and testable.** Strict TypeScript, ESM and UMD bundles, declarations
  for every export, component/jsdom tests, and 175 tests across
  15 files.

## Supported challenge types

| Type id | Name | Interaction | What the user does | Answer submitted |
|---|---|---|---|---|
| `SLIDER` | Slider puzzle | `slide` | Drag the puzzle piece until it fits the gap. | `{ kind: 'slide', x }` |
| `ICON_PICK` | Icon pick | `click` or `sequence-click` | Click the requested 2D icon, or click all requested icons in order. | `{ kind: 'click', points }` or `{ kind: 'sequence-click', points }` |
| `SOLID_PICK` | Solid pick | `click` or `sequence-click` | Click the requested 3D shape, or click all requested shapes in order. | `{ kind: 'click', points }` or `{ kind: 'sequence-click', points }` |
| `ROTATE` | Rotate to align | `rotate` | Rotate the inner disc clockwise until it lines up with the background. | `{ kind: 'rotate', angle }` |
| `ICON_PAIR` | Pair match | `pair-click` | Click the two identical shapes, in either order. | `{ kind: 'click', points: [p1, p2] }` |
| `SHAPE_COUNT` | Count and choose | `number` | Count the target shapes, then choose the matching number on the keypad. | `{ kind: 'number', value }` |

The server response never contains target coordinates, answers or tolerances. The
SDK validates the response shape, renders it, and submits only the user's answer
and `track.v1` telemetry. Exact wire shapes are in
[docs/PROTOCOL.md](docs/PROTOCOL.md).

## Installation

**There is no public npm registry release yet.** Each Kestrel release ships
`kestrel-vue3-1.0.0.tgz`; install that tarball directly. The package name is
`@kestrel/vue3`.

```bash
# From the release artifact
npm install ./kestrel-vue3-1.0.0.tgz
```

Or build the tarball from a checkout:

```bash
npm ci
npm run build
npm pack          # writes kestrel-vue3-1.0.0.tgz
npm install ./kestrel-vue3-1.0.0.tgz   # from your application
```

Requirements: Vue `^3.2.0` (the development build uses Vue 3.5.48), Node 20 or
newer for building and testing, and a modern browser with Pointer Events. The
package ships an ESM entry, a UMD entry, TypeScript declarations and one
self-contained stylesheet:

```ts
import { KestrelCaptcha } from '@kestrel/vue3';
import '@kestrel/vue3/style.css';
```

Script-tag integrations can use `dist/kestrel-vue3.umd.cjs` (global
`KestrelVue3`) with a global `Vue` 3.2+ build and `dist/style.css`. A runnable
Vite + Vue example lives in [examples/vue-quickstart](examples/vue-quickstart).

## Quick start

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@kestrel/vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const locale = ref<'zh-CN' | 'en-US'>('zh-CN');
const ticket = ref('');

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
}

function retryRemaining(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

async function onLoginFailed(response: Response) {
  // The server can restore the same ticket only for a final HTTP 401 with
  // unspent retry budget. Keep it and let the user re-enter the password.
  if (response.status === 401 && retryRemaining(response) > 0) return;
  ticket.value = '';
  await captcha.value?.reset();
}
</script>

<template>
  <KestrelCaptcha
    ref="captcha"
    api-base="/kestrel"
    scene="login"
    :locale="locale"
    @verified="onVerified"
  />
</template>
```

Import the stylesheet once in your application entry, for example
`import '@kestrel/vue3/style.css'` in `main.ts`. The complete login flow, including
ticket handling and the locale switcher, is in
[examples/vue-quickstart/src/App.vue](examples/vue-quickstart/src/App.vue). For
inline versus submit-then-modal flows, see
[docs/LOGIN_PATTERNS.md](docs/LOGIN_PATTERNS.md).

## Backend contract

The SDK is **client-only**. It talks to the Kestrel server at `apiBase` and your
own backend; it never checks credentials itself.

![Kestrel Vue 3 SDK backend contract sequence: three swimlanes (browser Vue/SDK, business backend, Kestrel server) with seven messages — challenge request, CHALLENGE or ALLOW plus ticket, verify, PASS plus kt_ ticket, business request with credentials and ticket, verifyTicket(ticket, scene) atomic consume/check, and business result or Retry-Remaining; a compact footer states the default single-use budget and that verifyTicket is strictly single-use](docs/diagrams/en/backend-contract.png)

1. The component requests a challenge with `scene`, `locale` and environment
   signals. The server may instead answer `ALLOW` with a ticket (silent pass);
   the component emits `verified` in that case too.
2. The user completes the challenge. The SDK sends `challengeId`, `answer` and
   `track.v1` telemetry to `/v1/verify` and receives a short-lived ticket on `PASS`.
3. Your backend sends the ticket to the Kestrel server's ticket-verification
   integration **before** checking the password or performing the protected
   action. The ticket is time-limited and bound to the same `scene`. It is
   single-use by default: the Spring Boot starter's `@KestrelProtected`
   `retryableAttempts` defaults to `1`, and `KestrelVerifier.verifyTicket`
   remains strictly single-use. A server may explicitly opt into a finite
   budget (the login example configures `3`), which allows at most that many
   protected requests with the same ticket. The starter reads
   `X-Kestrel-Ticket` by convention.
4. After consuming a ticket, the starter returns
   `X-Kestrel-Ticket-Retry-Remaining` on its response (for `N=3`: `2`, `1`,
   `0`; single-use/default: `0`). Only a final HTTP `401`
   with an unexpired ticket and remaining budget `> 0` restores the same
   ticket: keep it, focus the password field and retry without a new challenge.
   If the header is `0` or missing, or the failure is not a `401` (including
   `403 KESTREL_INVALID_TICKET` / `KESTREL_REQUIRED`, rate limits and server
   errors), the ticket is invalid or exhausted: clear it and call `reset()`.
   Expiry, a wrong scene, a network error or an ambiguous request has the same
   outcome. Clear the ticket after success too. Cross-origin browsers can read
   the header only when the backend exposes it with
   `Access-Control-Expose-Headers`. A retry budget never replaces account/IP
   rate limiting or lockout.

The SDK never calls your login endpoint, never validates a ticket, and never
logs tickets or answers. See [docs/INTEGRATION.md](docs/INTEGRATION.md) for a
worked backend example and [docs/PROTOCOL.md](docs/PROTOCOL.md) for the wire
contract. [docs/LOGIN_PATTERNS.md](docs/LOGIN_PATTERNS.md) compares inline and
deferred modal flows and explains the retry boundary. The server itself is not
part of this Apache-2.0 repository.

## Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `apiBase` | `string` | `''` | Kestrel API prefix such as `/kestrel`. Trailing slashes are removed. With `''`, requests go to same-origin `/v1/challenge` and `/v1/verify`. |
| `scene` | `string` | `'login'` | Business scene sent with the challenge and bound to the ticket. Use the same value on the backend. |
| `siteKey` | `string` | — | Optional site identifier, sent only when provided. |
| `theme` | `string` | — | Optional server-side visual theme id, sent only when provided. This is not the SDK's CSS theme; use CSS variables for that. |
| `locale` | `string` | `'zh-CN'` | UI copy and prompt language. `en` / `en-*` normalize to `en-US`; Chinese and any other tag normalize to `zh-CN`. The normalized value is sent as `locale` and `client.language`. |
| `title` | `string` | localized | Overrides the localized secondary card title when non-empty (`安全验证` / `Security check` by default). The Aperture K rule/wordmark header stays; the title is not translated automatically. |
| `mode` | `'inline' \| 'modal'` | `'inline'` | Embedded card, or a centered dialog opened with `open()` and dismissed with `close()`. |
| `appearance` | `'light' \| 'dark'` | `'light'` | Light or dark `--kst-*` token set. Sets `data-appearance` on the root. |
| `preferredType` | `ChallengeType` | — | Lab/test hint, sent only when provided. The server considers it only when its operator policy allows preference for that scene (for example the exact `demo` scene of a lab) and an eligible recipe exists; it never overrides risk or server policy. Omit it from production login/action flows. |
| `preferredRecipe` | `string` | — | Lab/test recipe hint, sent only when provided. Subject to the same scene/eligibility rules as `preferredType`; omit from production login/action flows. |
| `telemetryLevel` | `'full' \| 'minimal' \| 'off'` | `'full'` | `minimal` keeps only `webdriver`, `language` and `timezone` in the signal object; pointer and click samples are still sent. `off` reads no environment signals or samples and sends `privacyMode: 'off'` on verify. |
| `requestTimeoutMs` | `number` | `30000` | Timeout in milliseconds for each challenge and verify request. Valid range `1000..120000` inclusive; other values fall back to `30000`. Direct `postJson`/endpoint helpers use `normalizePostJsonTimeoutMs`: the same range, with an omitted or invalid `timeoutMs` falling back to `15000`. |
| `autoLoad` | `boolean` | `true` | `false` shows a start button first. In modal mode the challenge loads when `open()` is called. |
| `headers` | `Record<string, string>` | — | Extra headers merged over the default `Accept` / `Content-Type` headers. Never put secrets in a browser bundle. |

Request defaults: `POST`, JSON, `Accept: application/json`,
`Content-Type: application/json`, `credentials: 'same-origin'`, `cache: 'no-store'`,
and the normalized `requestTimeoutMs` (default 30,000 ms) passed to both
endpoints. Direct `postJson` / request-helper calls validate `timeoutMs` with
`normalizePostJsonTimeoutMs`; an omitted or invalid value falls back to
15,000 ms. Request-affecting prop changes
(`apiBase`, `scene`, `siteKey`, `theme`, `locale`, `preferredType`,
`preferredRecipe`, `telemetryLevel`, `requestTimeoutMs`, `autoLoad`, `headers`)
abort in-flight work, reset state, and reload when `autoLoad` is enabled.

## Events

| Event | Payload | Emitted when |
|---|---|---|
| `verified` | `{ ticket: string; expiresIn: number; challengeId?: string; type?: ChallengeType }` | `/v1/verify` returned `PASS`, or `/v1/challenge` returned `ALLOW`. `ALLOW` has no `challengeId` or `type`. |
| `failed` | `{ code: string; message: string }` | A structured rejection: mismatch, expiry, risk block, rate limit, license error, invalid request, server error or local challenge expiry. The message is localized. |
| `error` | `{ code: string; message: string }` | A transport problem: network failure, timeout or malformed response. The message is localized. |
| `loaded` | `{ challengeId: string; type: ChallengeType; interaction: InteractionKind; prompt: ChallengePrompt }` | A challenge has been validated and is interactive. |
| `closed` | — | A modal was closed by the close button, backdrop, Escape or `close()`. |

`failed` and `error` are mutually exclusive. `verified` carries the raw ticket;
store it only long enough to make the protected request. The SDK never logs
tickets or answers.

## Exposed methods

| Member | Signature | Description |
|---|---|---|
| `refresh` | `() => Promise<void>` | Clear the ticket, answer and error, then load a new challenge. |
| `reset` | `() => Promise<void>` | Same as `refresh`. Call after the server's retry budget is exhausted or a failure rejects the ticket; see the backend contract. |
| `open` | `() => void` | Modal only: show the dialog and load a challenge when idle, in error or blocked. |
| `close` | `() => void` | Modal only: close the dialog. Ignored while verifying; emits `closed` and restores focus. |
| `getState` | `() => KestrelCaptchaState` | Snapshot of `{ status, challengeId, type, interaction, prompt, ticket, expiresIn, secondsRemaining, error, answer }`. |
| `getTicket` | `() => string \| null` | The current ticket after `success`, otherwise `null`. |

```ts
const state = captcha.value?.getState();
// state?.status: 'idle' | 'loading' | 'ready' | 'verifying' | 'success' | 'error' | 'blocked'
```

The root element also exposes `data-state`, `data-kestrel-ready`, `data-locale`,
`data-mode`, `data-appearance`, `data-interaction` and `data-challenge-type`.
The full type surface is documented in [docs/API.md](docs/API.md).

## Challenge interactions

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

## Telemetry and privacy

`/v1/verify` sends one `telemetry` object with `schema: 'track.v1'`:

| Field | Contents | Limits |
|---|---|---|
| `privacyMode` | Present only for `telemetryLevel="off"`, with the value `'off'`. | Absent from `full` and `minimal` payloads. |
| `durationMs` | Milliseconds from the first interaction to submission. | Rounded, non-negative. `0` only when no interaction was recorded or telemetry is `off`; an immediate keyboard submission still carries at least `1` ms. |
| `pointer` | `{ x, y, t }` samples relative to the canvas in `0..1`; `t` is milliseconds since the first interaction. | Evenly down-sampled to at most **256** points, keeping the first and last. |
| `clicks` | `{ x, y, t, n }` samples relative to the canvas; `n` is a one-based click index. | Only the latest **32** are kept. |
| `signals` | Environment signals, described below. | `minimal` keeps three fields; `off` sends `{}`. |
| `locale` | Normalized `zh-CN` or `en-US` for the attempt. | — |

`full` signals include `webdriver`, `languages`, `language`, `platform`,
`timezone`, `hardwareConcurrency`, `deviceMemory`, `touchPoints`, `screen { w, h }`,
`viewport { w, h }`, `devicePixelRatio` and `cookieEnabled` when the browser
exposes them. `telemetryLevel="minimal"` sends only `webdriver`, `language` and
`timezone`. In `full` mode only, `signals` may also include `automationHints`: a
short list of fixed helper categories (`playwright`, `webdriver-globals`,
`chromedriver-globals`, `phantom-nightmare`) detected from a bounded set of
browser global helper names; raw values and property contents are never read.
These hints are optional, forgeable and may be absent for stealth or OS-level
automation; they are a supplemental risk hint, not proof that a visitor is a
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

## Theming

Import `@kestrel/vue3/style.css` once. All styles are scoped under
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

| Token | Light default | Used for |
|---|---|---|
| `--kst-card-bg` | `#ffffff` | Card surface |
| `--kst-text` / `--kst-text-2` / `--kst-text-3` | `#101828` / `#475467` / `#667085` | Primary, secondary and muted text |
| `--kst-border` / `--kst-border-strong` | `#e4e7ec` / `#d0d5dd` | Hairlines and stronger borders |
| `--kst-primary-bg` / `--kst-primary-hover-bg` / `--kst-primary-active-bg` | `#2563eb` / `#1d4ed8` / `#1e40af` | Primary actions |
| `--kst-primary-soft` / `--kst-primary-border` | `#eff4ff` / `#bfd0ff` | Tinted states |
| `--kst-cobalt` | `#2563eb` | Slider fill and some legacy aliases |
| `--kst-focus` / `--kst-focus-ring` | `#2563eb` / `0 0 0 4px rgba(37, 99, 235, 0.16)` | Focus outline and halo |
| `--kst-success` / `--kst-danger` / `--kst-warning` | `#079455` / `#d92d20` / `#dc6803` | Status colours |
| `--kst-shadow` | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)` | Card shadow |
| `--kst-card-radius` / `--kst-canvas-radius` / `--kst-control-radius` | `14px` / `10px` / `10px` | Shape |
| `--kst-font` | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | Type stack |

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

## Error handling and auto-refresh

| Situation | State | Event | Automatically loads a new challenge? |
|---|---|---|---|
| Wrong answer (`KESTREL_MISMATCH`) | `error` | `failed` | Yes, after a random 900–1400 ms |
| Challenge expired (`KESTREL_EXPIRED`), including local countdown expiry | `error` | `failed` | Yes, after a random 900–1400 ms |
| Risk blocked, rate limited or invalid license (`KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED`, `KESTREL_LICENSE_INVALID`) | `blocked` | `failed` | No — explicit retry only |
| Other structured rejection (for example `KESTREL_BAD_REQUEST`, `KESTREL_INTERNAL`, unknown server code) | `error` | `failed` | No |
| Network error, timeout or malformed response (`KESTREL_NETWORK_ERROR`, `KESTREL_TIMEOUT`, `KESTREL_BAD_RESPONSE`) | `error` | `error` | No |
| Request aborted by a newer load, prop change, close or unmount (`KESTREL_ABORTED`) | Set by the action that cancelled it | None — the cancelled request is ignored | n/a — stale responses are discarded |
| `PASS` or `ALLOW` | `success` | `verified` | n/a — stays until `reset()` / `refresh()` or remount |

While an automatic refresh is pending, the old challenge stays visible and
locked and a localized "loading a new challenge" message is shown. A manual
retry button appears for the other states. `success` never advances by itself.
Every load and verify carries an increasing epoch and an `AbortController`, so
stale responses and cancelled requests are discarded.

`failed`/`error` messages are localized by code. The SDK deliberately never
renders unknown server diagnostics: a Chinese card cannot be polluted by an
English server message. See [docs/FAQ.md](docs/FAQ.md#errors-and-refreshing) for
troubleshooting.

## Localization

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

## Browser support and SSR

The package targets modern evergreen browsers with native ES2020, Pointer
Events, `AbortController` and `fetch`: current Chrome, Edge, Firefox and Safari
on desktop and mobile. Internet Explorer 11 is not supported. The SDK uses
Pointer Events for drag and touch, so older embedded webviews without them are
not supported. The automated suite includes Node unit tests, jsdom component
tests, a real-Chrome Playwright browser suite (11 scenarios / 375 assertions:
keypad sampling, `off` privacy, blocked image URLs, modal focus/Escape/scroll,
responsive layouts and timeout) and axe-core WCAG 2 A/AA audits of three light
states (0 violations on release). See [CONTRIBUTING.md](CONTRIBUTING.md) for
the configured checks. Automated checks do not replace testing your target
browser/assistive-technology matrix; Firefox/Safari and dark-theme axe states
are not covered by this suite.

**SSR:** the component is browser-only in practice. It uses `Teleport`, pointer
measurement and per-instance random IDs, so server-rendered markup should not be
hydrated as-is. In Nuxt or any Vue SSR setup, render it inside a client-only
boundary (`<ClientOnly>` in Nuxt) or register it from a client-only plugin. See
[docs/INTEGRATION.md](docs/INTEGRATION.md#nuxt-and-ssr) for both patterns. A UMD
build is available for pages that use a global `Vue` 3.2+ build instead of a
bundler.

## TypeScript usage

The package is written in strict TypeScript and ships declarations for the
component, props, events, state and protocol types. Use the exposed interface
for template refs:

```ts
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
  type FailedEvent,
  type ChallengeType,
} from '@kestrel/vue3';

function onVerified(event: VerifiedEvent) {
  console.log(event.ticket, event.expiresIn, event.challengeId);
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

## Development and testing

```bash
npm ci
npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome
npm pack             # runs prepack -> build, then writes kestrel-vue3-1.0.0.tgz
```

`npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome` is the repository's quality gate; see
[CONTRIBUTING.md](CONTRIBUTING.md) and `package.json` for the exact scripts it
expands to. The current suite reports 175 passing tests across
15 files, including Node protocol/telemetry tests and jsdom component tests.
The browser command launches Vite's harness against a locally installed
Chrome/Chromium (`KESTREL_E2E_CHROME`/`CHROME_PATH` overrides discovery;
`--require-chrome` makes a missing browser a failure instead of a clear skip)
and runs `axe-core` tags `wcag2a,wcag2aa`; coverage thresholds are 90%
statements/functions/lines and 80% branches (actual statements 96.12%, branches 88.47%, functions 96.40%, lines 96.12%).
CI targets Node 20.x, 22.x and 24.x and runs the browser step with
`--require-chrome` on Ubuntu's preinstalled Chrome. Local Windows Chrome 159
results are recorded in CHANGELOG; GitHub-hosted CI has not been observed here.
Automated checks do not replace testing your own supported browsers and
assistive technologies.

The built `dist/` contains `kestrel-vue3.js` (ESM), `kestrel-vue3.umd.cjs` (UMD),
`index.d.ts` and related declarations, and `style.css`. Run
`npm run build` from a clean checkout before consuming the local `file:../..`
dependency used by the example. Recorded release sizes are
88,255 bytes for the ESM bundle, 66,510 bytes for the UMD bundle,
23,582 bytes for the stylesheet and 77,464 bytes for the tarball.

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

| Document | Read it for |
|---|---|
| [docs/API.md](docs/API.md) | Complete props, events, exposed methods, types, exports and accessibility notes |
| [docs/INTEGRATION.md](docs/INTEGRATION.md) | Vanilla and Vue 3 setup, login flow, backend example, modal mode, theming, locale and Nuxt/SSR |
| [docs/LOGIN_PATTERNS.md](docs/LOGIN_PATTERNS.md) | Inline vs submit-then-modal flows, Passkey/MFA/SSO and sensitive-action patterns, ticket retry boundaries |
| [docs/THEMING.md](docs/THEMING.md) | Every `--kst-*` token (light and dark), class hooks, sizing, motion and screenshot notes |
| [docs/PROTOCOL.md](docs/PROTOCOL.md) | `/v1` request and response shapes, `track.v1` telemetry, error codes, tickets, samples and versioning |
| [docs/FAQ.md](docs/FAQ.md) | CORS, mixed content, loading failures, 403/429, locale, Vue/SSR, telemetry off, image URLs, timeouts and ticket reuse |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Non-binding ideas for future releases |
| [docs/README.md](docs/README.md) | Documentation index |
| [examples/README.md](examples/README.md) | Running the Vite + Vue example |
| [CHANGELOG.md](CHANGELOG.md) | Release history |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Development workflow and review checklist |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability privately |
| [SUPPORT.md](SUPPORT.md) | Support routes and what to include in a report |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Community expectations |
| [NOTICE](NOTICE) | Trademarks and bundled assets |
| [LICENSE](LICENSE) | Apache License 2.0 |

Chinese documentation: [README.zh-CN.md](README.zh-CN.md) and
[docs/zh-CN/README.md](docs/zh-CN/README.md).

## Contributing, security and license

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
before you start, follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and report
vulnerabilities privately as described in [SECURITY.md](SECURITY.md) — not in a
public issue. General questions and support routes are in
[SUPPORT.md](SUPPORT.md).

This project is licensed under [Apache-2.0](LICENSE). "Kestrel" and the Aperture
K mark are trademarks of the Kestrel project; the license does not grant
trademark rights. See [NOTICE](NOTICE). The Kestrel server is a separate product
with its own commercial license and is not part of this repository.
