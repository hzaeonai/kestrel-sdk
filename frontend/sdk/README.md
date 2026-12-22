# @hzaeonai/kestrel-vue3

Kestrel — risk-adaptive human verification (CAPTCHA) component for Vue 3. `v2.0.1`

- Six challenge types, six interactions: slide (`SLIDER`), single pick (`ICON_PICK` / `SOLID_PICK` → `click`), ordered pick (`sequence-click`), rotate-to-align (`ROTATE`), find-the-identical-pair (`ICON_PAIR`), and number pad (`SHAPE_COUNT`).
- Kestrel UI 2.0 visual system — white card, `#E4E7EC` hairlines, 14px radius, soft shadow, `#2563EB` primary, clean modern controls. Light and dark `appearance`; inline and modal modes.
- Strict localization: `zh-CN` and `en-US`. Every title, button, hint, status, readout, countdown, error and accessible label comes from the active locale's dictionary. Changing `locale` reloads the challenge in the new language.
- Zero runtime dependencies (`vue` is the only peer). Self-contained CSS, no remote fonts, images, CDNs or telemetry endpoints.
- Accessible keyboard operation, focus rings, 44px touch targets and `prefers-reduced-motion` support.

## Install

Install the package in your Vue 3.2+ project. Check the registry for the version you plan to pin.

```bash
npm install @hzaeonai/kestrel-vue3
```

For a registry-restricted environment, install the tarball supplied with your delivery bundle. Use the file path and name from the bundle.

```bash
npm install /path/to/delivery/sdk/hzaeonai-kestrel-vue3-2.0.1.tgz
```

```ts
import { createApp } from 'vue';
import KestrelCaptcha from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';
import App from './App.vue';

createApp(App).component('KestrelCaptcha', KestrelCaptcha).mount('#app');
```

Named import is also available: `import { KestrelCaptcha } from '@hzaeonai/kestrel-vue3'`.

### UMD

`dist/kestrel-vue3.umd.cjs` exposes the global `KestrelVue3` with `KestrelVue3.KestrelCaptcha` (and the default export at `KestrelVue3.default`). The host page must provide the global `Vue` (3.2+).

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

## Quick start

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose } from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const locale = ref<'zh-CN' | 'en-US'>('zh-CN');
const ticket = ref('');

function onVerified(payload: { ticket: string; expiresIn: number }) {
  ticket.value = payload.ticket;
}

function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

async function onLoginFailed(response: Response) {
  // Keep the same ticket only for a final 401 with unspent retry budget.
  if (response.status === 401 && retryBudget(response) > 0) return;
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

Do **not** pass `preferred-type` or `preferred-recipe` in production login flows; they exist for the lab and tests. When `theme` is omitted, no `theme` field is sent. `apiBase` trailing slashes are stripped; the default `''` posts to same-origin `/v1/challenge` and `/v1/verify`.

## Props

| Prop               | Type                           | Default    | Description                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | ------------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiBase`          | `string`                       | `''`       | Kestrel API prefix such as `/kestrel`; trailing slashes are removed.                                                                                                                                                                                                                                                                                                                                            |
| `scene`            | `string`                       | `'login'`  | Business scene sent with every challenge request.                                                                                                                                                                                                                                                                                                                                                               |
| `siteKey`          | `string`                       | —          | Sent only when provided.                                                                                                                                                                                                                                                                                                                                                                                        |
| `theme`            | `string`                       | —          | Visual theme id; sent only when provided.                                                                                                                                                                                                                                                                                                                                                                       |
| `locale`           | `string`                       | `'zh-CN'`  | UI and prompt language. `en` / `en-*` normalize to `en-US`; Chinese and any unknown tag normalize to `zh-CN` (same fallback as the server). The normalized value is sent as `locale` and `client.language`.                                                                                                                                                                                                     |
| `title`            | `string`                       | localized  | Overrides the card title (`安全验证` / `Security check`) when non-empty.                                                                                                                                                                                                                                                                                                                                        |
| `showBranding`     | `boolean`                      | `true`     | Controls branding in all card states. `false` hides the built-in marks and any custom `brand` slot.                                                                                                                                                                                                                                                                                                             |
| `mode`             | `'inline' \| 'modal'`          | `'inline'` | Embedded card or centered dialog.                                                                                                                                                                                                                                                                                                                                                                               |
| `appearance`       | `'light' \| 'dark'`            | `'light'`  | Light or dark token set (`data-appearance`).                                                                                                                                                                                                                                                                                                                                                                    |
| `preferredType`    | `ChallengeType`                | —          | Lab/test preference; sent only when provided.                                                                                                                                                                                                                                                                                                                                                                   |
| `preferredRecipe`  | `string`                       | —          | Lab/test recipe id; sent only when provided.                                                                                                                                                                                                                                                                                                                                                                    |
| `telemetryLevel`   | `'full' \| 'minimal' \| 'off'` | `'full'`   | `minimal` keeps only `webdriver`, `language` and `timezone` in signals; `full` may also add optional fixed-category `automationHints`. `off` reads no environment signals and collects no pointer, click or duration data; verify telemetry carries `privacyMode: 'off'`, `durationMs: 0`, empty samples and `signals: {}`, while the challenge request uses `client.signals: {}` and `client.timezone: 'UTC'`. |
| `requestTimeoutMs` | `number`                       | `30000`    | Timeout for each challenge and verify request. Finite values in `1000..120000` are kept; invalid values fall back to `30000`. Direct `postJson`/endpoint-helper calls use `normalizePostJsonTimeoutMs`: the same inclusive range, with an omitted or invalid `timeoutMs` falling back to `15000`.                                                                                                               |
| `autoLoad`         | `boolean`                      | `true`     | `false` shows a start button first (`开始验证` / `Start verification`).                                                                                                                                                                                                                                                                                                                                         |
| `headers`          | `Record<string, string>`       | —          | Extra headers merged over the default challenge/verify request headers.                                                                                                                                                                                                                                                                                                                                         |

Requests are `POST`, JSON (`Accept` and `Content-Type: application/json`), `credentials: 'same-origin'`, with an `AbortController` timeout from `requestTimeoutMs` (default 30,000 ms). Direct helpers validate `timeoutMs` through `normalizePostJsonTimeoutMs`: 1,000–120,000 ms is kept and an omitted/invalid value falls back to 15,000 ms.

## Events

| Event      | Payload                                      | When                                                                                                                                                                                                      |
| ---------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verified` | `{ ticket, expiresIn, challengeId?, type? }` | `ALLOW` (seamless approval, no `challengeId` / `type`) or `PASS` from `/v1/verify`.                                                                                                                       |
| `failed`   | `{ code, message }`                          | Structured rejection: `KESTREL_MISMATCH`, `KESTREL_EXPIRED`, `KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED`, `KESTREL_LICENSE_INVALID`, `KESTREL_BAD_REQUEST`, `KESTREL_INTERNAL`, or a local TTL expiry. |
| `error`    | `{ code, message }`                          | Transport problem: `KESTREL_NETWORK_ERROR`, `KESTREL_TIMEOUT`, `KESTREL_BAD_RESPONSE` (including malformed 2xx JSON or invalid payload structure).                                                        |
| `loaded`   | `{ challengeId, type, interaction, prompt }` | A challenge is ready.                                                                                                                                                                                     |
| `closed`   | —                                            | A modal was closed (close button, backdrop, Escape or `close()`).                                                                                                                                         |

`failed` and `error` are mutually exclusive. `message` is already localized for the active `locale`. The SDK never calls the host's login endpoint and never logs tickets or answers to the console.

## Exposed API (`defineExpose`)

```ts
interface KestrelCaptchaExpose {
  refresh(): Promise<void>; // clear ticket/error/answer and load a new challenge
  reset(): Promise<void>; // same as refresh; call when the ticket is spent or rejected
  open(): void; // modal: show and load when idle/error/blocked
  close(): void; // modal: close; ignored while verifying
  getState(): KestrelCaptchaState;
  getTicket(): string | null;
}
```

`getState()` returns a snapshot of `{ status, challengeId, type, interaction, prompt, ticket, expiresIn, secondsRemaining, error, answer }`. `getTicket()` returns a ticket only after `success`.

## Lifecycle and state

```text
idle → loading → ready → verifying → success | error | blocked
```

- `success` stays until the host calls `reset()` / `refresh()` or remounts; it never advances automatically.
- `KESTREL_MISMATCH` / `KESTREL_EXPIRED` (or local challenge TTL expiry) clear the answer, show localized copy and auto-load a new challenge after a random `900–1400ms`. The old challenge stays visible and locked during that pause.
- `KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED`, `KESTREL_LICENSE_INVALID` and HTTP 403/429 enter `blocked`; there is **no** auto-refresh loop — a localized message and retry button are shown.
- Network, timeout and malformed responses enter `error` with a localized message and retry button; no auto-loop.
- Every load/verify carries an incrementing epoch and `AbortController`, so stale or cancelled responses are discarded.

Changing any request-affecting prop (`apiBase`, `scene`, `siteKey`, `theme`, `locale`, `preferredType`, `preferredRecipe`, `telemetryLevel`, `requestTimeoutMs`, `autoLoad`, `headers`) resets the state and reloads when `autoLoad` is enabled.

### DOM state contract

The root `.kestrel-captcha` exposes:

| Attribute             | Values                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `data-state`          | `idle`, `loading`, `ready`, `verifying`, `success`, `error`, `blocked`                            |
| `data-kestrel-ready`  | `"true"` only while a challenge is loaded and interactive; otherwise `"false"`                    |
| `data-locale`         | `zh-CN` or `en-US` (normalized)                                                                   |
| `data-mode`           | `inline` or `modal`                                                                               |
| `data-appearance`     | `light` or `dark`                                                                                 |
| `data-interaction`    | `slide`, `click`, `sequence-click`, `rotate`, `pair-click`, `number` when a challenge exists      |
| `data-challenge-type` | `SLIDER`, `ICON_PICK`, `SOLID_PICK`, `ROTATE`, `ICON_PAIR`, `SHAPE_COUNT` when a challenge exists |

The root also carries `kestrel-captcha--inline|modal` and `kestrel-captcha--<status>` classes; `.k-card` repeats `data-state`.

## Interactions and answer semantics

- **slide** — `params`: `pieceTop`, `pieceWidth`, `pieceHeight`, `maxSlide`. The piece moves from `left = progress * maxSlide / canvas.width * 100%` (clamped so `maxSlide` never exceeds `canvas.width - pieceWidth`). Dragging the 48px handle across `trackWidth - 48px` maps `progress` linearly to `0..10000`; `x = Math.round(progress * 10000)`. Releasing below `0.02` snaps back without submitting. Keyboard: `ArrowLeft/Right` ±0.01 (Shift ±0.02), `Home`/`End`, `Enter`/`Space` submits. `role="slider"`, `aria-valuemin=0`, `aria-valuemax=10000`, `aria-valuenow` is the rounded value. (If you override the handle width, keep the railwrap inset at half the width; the drag math reads the handle's rendered width.)
- **click** — clicking the canvas normalizes coordinates against the canvas rect to integers `0..10000`, places a marker, and submits `{ kind: 'click', points: [{ x, y }] }` after about 180ms. Arrow keys move the keyboard target (Shift is faster); `Enter`/`Space` confirms.
- **sequence-click** — collects up to `params.maxClicks` (default 3) ordered markers and submits `{ kind: 'sequence-click', points: [...] }`. The clear button resets markers before submission (click telemetry keeps its sequence). Arrow keys + `Enter`/`Space` place markers from the keyboard.
- **rotate** — clockwise angle accumulates from pointer movement around the canvas center (`atan2` with screen y down) using shortest-angle deltas across the ±180° seam. A drag must turn at least 2° before release submits `{ kind: 'rotate', angle }` (rounded integer `0..359`); a click or small jitter keeps the current angle and does not submit. Keyboard: `ArrowLeft/Right` ±2° (Shift ±10°), `Home` resets to 0, `Enter`/`Space` submits. `role="slider"`, `aria-valuemin=0`, `aria-valuemax=359`, localized `aria-valuetext`; the pill under the canvas shows the localized readout (`旋转角度 45°` / `Rotation angle 45°`).
- **pair-click** — `ICON_PAIR` always needs exactly two picks (`params.maxClicks` is normalized to 2). The second marker triggers submission of `{ kind: 'click', points: [p1, p2] }` after about 160ms in click order. Clear removes both markers before submission. Keyboard works like click, pressing `Enter`/`Space` twice.
- **number** — the keypad renders buttons `1..params.maxValue` (default 8, clamped to `1..10`), with `data-value` on each key. Clicking or keyboard-activating a key immediately submits `{ kind: 'number', value: n }` and locks the pad. Each activation records one click sample before submission (keyboard activation uses the activated key's centre), so `full`/`minimal` submissions carry a click and positive `durationMs`; `off` records neither.

Prompt text sits above the canvas (`aria-live="polite"`), and each canvas is a `role="img"`-style target labelled with the server prompt (rotate is a `role="slider"`). Canvas corners are 10px; reduced-motion disables shimmer, ripple and transitions.

### Protocol validation

`parseChallengeResponse` throws `KESTREL_BAD_RESPONSE` (transport error) for malformed payloads, including:

- `ROTATE` requires `interaction: 'rotate'`, both `images.background` and `images.inner`, and finite `params.diameter` within `80..280`.
- `ICON_PAIR` requires `interaction: 'pair-click'` and `images.background`; `params.maxClicks` is normalized to 2.
- `SHAPE_COUNT` requires `interaction: 'number'` and `images.background`; `params.maxValue` falls back to 8 and is clamped to an integer `1..10`.
- Legacy `SLIDER` (slide) and `ICON_PICK` / `SOLID_PICK` (click, sequence-click) keep their original validation. Unknown types/interactions and cross-mismatched new contracts are rejected.
- Unknown extra `params` fields are dropped.
- Every supplied image (`background` required; optional `piece`/`inner` when present) must be an embedded PNG, JPEG or WebP Base64 data URL that passes `parseImageDataUrl`: strict canonical Base64, no whitespace/control characters, non-empty, at most 2,000,000 characters per image, `image/jpg` normalized to `image/jpeg`. Remote/protocol-relative URLs, `javascript:`, SVG/HTML, `data:text`, malformed and overlong values fail with generic transport `KESTREL_BAD_RESPONSE` without echoing the original string. All `<img :src>` bindings use validated images; there is no `v-html`.

`isCaptchaAnswer` / `serializeAnswer` accept `slide` (`x` 0..10000), `click` (1 or 2 points), `sequence-click` (1..8 points), `rotate` (integer 0..359) and `number` (integer 1..10). `serializeAnswer` returns detached plain JSON-ready objects and throws a non-transport `KESTREL_BAD_REQUEST` for invalid answers.

## Localization

All UI strings live in `src/i18n.ts`; the two dictionaries (`zh-CN`, `en-US`) have identical keys and the same `{placeholder}` sets. Switching `locale` changes the card title, buttons, hints, timer/countdown, status and error copy, readouts, brand line and every `aria-label`/`title`.

- Locale normalization: `en`, `en-*` (case-insensitive, `_` accepted) → `en-US`; `zh-*`, empty, missing and unknown tags → `zh-CN`. The server applies the same fallback, and `buildChallengeRequest` sends the normalized value as both `request.locale` and `request.client.language`, so the server prompt language always matches the card.
- Error copy: every known protocol code and common HTTP status maps to localized text. Unknown codes never render raw server diagnostics (which may be English); they fall back to a localized generic message. `getErrorMessage(code, locale, serverMessage?)` keeps its third parameter for backward compatibility but does not display it.
- Exported helpers: `normalizeLocale`, `isZhLocale`, `getCopy`, `getErrorMessage`, `formatCopy`, `CAPTCHA_COPY`, `DEFAULT_LOCALE`, `type SupportedLocale`, `type CaptchaCopy`.

## Theming — Kestrel UI 2.0

### Card branding

Place the inline component anywhere in your form, including between the password field and the submit button. Kestrel branding is visible by default. To show only the verification UI, set `:show-branding="false"`. Keep branding enabled and supply the `#brand` slot to show your own logo or text in the card header. Supplying the slot removes the built-in marks throughout the card. The title, instructions, and controls remain visible in all three modes.

```vue
<KestrelCaptcha api-base="/kestrel" scene="login" @verified="onVerified">
  <template #brand>
    <img src="/brand/logo.svg" alt="Your company" style="height: 24px; width: auto; max-width: 96px" />
  </template>
</KestrelCaptcha>
```

Use `title` for the verification heading and CSS variables for color and sizing. The server's `theme` setting selects the challenge artwork. Branding is presentation-only and preserves the current challenge and ticket.

Light defaults: white `#FFFFFF` card on `1px #E4E7EC` border with `14px` radius and a soft `0 1px 2px rgba(16,24,40,.05), 0 4px 12px rgba(16,24,40,.08)` shadow. Text is `#101828` / `#475467` / `#667085`; primary actions are `#2563EB` (`#1D4ED8` hover, `#1E40AF` active) with soft blue `#EFF4FF` / `#BFD0FF` surfaces. Success uses `#079455` on `#ECFDF3`, errors `#D92D20` on `#FEF3F2`, warnings `#DC6803` on `#FFFAEB`. Canvases use `10px` radius; the slider rail is `48px` tall light gray `#F2F4F7` with a blue fill and a white, blue-bordered `48×40px` handle that turns solid blue while dragging. The rotate ring is a clean dashed white ring with a blue knob and a neutral pill readout. Number keys are white bordered 4×2 keys with blue-soft hover and solid blue active state.

`appearance="dark"` swaps to a slate/navy token set (`data-appearance="dark"`); structure and semantics are unchanged.

Override any `--kst-*` token from a wrapper element — no need to touch internal selectors:

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #2563eb;
  --kst-primary-hover-bg: #1d4ed8;
  --kst-card-radius: 16px;
  --kst-font: 'Geist', 'Kestrel Sans SC', system-ui, sans-serif;
}
```

All legacy token names remain valid (`--kst-ink`, `--kst-paper`, `--kst-cobalt`, `--kst-cobalt-strong`, `--kst-signal`, `--kst-ion`, `--kst-text`, `--kst-text-2`, `--kst-text-3`, `--kst-card-bg`, `--kst-border`, `--kst-border-strong`, `--kst-rail`, `--kst-surface`, `--kst-surface-2`, `--kst-icon-hover`, `--kst-focus`, `--kst-success*`, `--kst-danger*`, `--kst-warning*`, `--kst-overlay-bg`, `--kst-canvas-bg`, `--kst-canvas-border`, `--kst-handle-bg`, `--kst-handle-fg`, `--kst-handle-hover-bg`, `--kst-primary-bg`, `--kst-primary-fg`, `--kst-primary-hover-bg`, `--kst-marker-bg`, `--kst-marker-fg`, `--kst-shadow`, `--kst-card-radius`, `--kst-canvas-radius`, `--kst-control-radius`, `--kst-font`, `--kst-font-mono`). Additional tokens: `--kst-text-placeholder`, `--kst-focus-ring`, `--kst-primary-active-bg`, `--kst-primary-soft`, `--kst-primary-border`, `--kst-handle-border`, `--kst-handle-active-bg`, `--kst-handle-active-fg`.

Fonts are never downloaded: the stack names `Geist`, `Kestrel Sans SC`, then falls back to `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`. Hosts may load Geist / Noto Sans SC locally to match the full Kestrel design system.

### Stable selectors

Hosts and E2E tests can rely on:

```text
.kestrel-captcha, .k-card, .k-head, .k-title, .k-countdown(.is-warning/.is-danger),
.k-icon-btn, .k-close, .k-loading, .k-skeleton, .k-skeleton__canvas, .k-skeleton__line, .k-spinner,
.k-idle, .k-idle__mark, .k-idle__hint, .k-start,
.k-stage, .k-prompt, .k-canvas, .k-canvas__bg,
.k-slide, .k-canvas--slide, .k-slide__piece, .k-slider-track, .k-slider-railwrap, .k-slider-rail,
.k-slider-fill, .k-slider-handle(.is-dragging),
.k-canvas--click, .k-canvas--sequence, .k-key-target, .k-marker(.k-marker--click/--seq/--pair),
.k-marker__ring, .k-marker__dot, .k-marker__seq,
.k-rotate, .k-canvas--rotate, .k-rotate__ring, .k-rotate-bar, .k-rotate-readout,
.k-sequence, .k-pair, .k-seq-bar, .k-pair-bar, .k-seq-progress, .k-pair-progress, .k-clear-btn,
.k-number, .k-canvas--number, .k-number-pad, .k-number-key[data-value],
.k-overlay(.k-overlay--busy/.k-overlay--shake), .k-overlay__icon, .k-overlay__title, .k-overlay__message, .k-overlay__auto,
.k-error-panel, .k-state-icon--error, .k-error-title, .k-error-message, .k-retry,
.k-success, .k-success__badge, .k-success__title, .k-success__hint,
.k-btn, .k-btn--primary, .k-btn--ghost, .k-foot, .k-foot__hint, .k-foot__brand, .k-sr-only
```

Treat the class names and state attributes above as the public styling/testing surface and everything else as internal markup.

## Accessibility

- Inline card is a `region` labelled by its title; modal is a `dialog` with `aria-modal="true"`, initial focus on the card, a Tab focus loop, Escape to close (ignored while verifying/cancelling is blocked), backdrop click to close, body scroll lock and focus restoration.
- Slide and rotate use `role="slider"` with ARIA value attributes and localized value text; click/sequence/pair provide arrow-key targeting with a visible cursor, Enter/Space confirmation and descriptive `aria-describedby` hints. The number pad is a labelled `role="group"` of native buttons.
- Status changes use polite live regions; errors use `role="alert"`. Focus rings are visible (`2px` outline plus soft `0 0 0 4px rgba(37,99,235,.16)` halo), disabled controls are non-interactive and dimmed, and interactive targets are at least 36–48px tall (number keys at least 44px).
- `prefers-reduced-motion: reduce` collapses all animations and transitions (shimmer, spinner, ripple, modal fade, pop).

## Telemetry and privacy

`/v1/verify` sends `telemetry` with `schema: 'track.v1'`:

- `durationMs`: milliseconds from first interaction to submission (`performance.now()`); `0` only when no interaction was recorded or telemetry is `off`. Once an interaction starts, the rounded value is at least `1` ms.
- `pointer`: `{ x, y, t }` samples relative to the canvas in `0..1`, down-sampled evenly to at most 256 points while keeping first and last.
- `clicks`: `{ x, y, t, n }` samples relative to the canvas in `0..1`, `n` one-based across the attempt, capped to the latest 32 entries.
- `signals`: optional `webdriver`, `languages`, `language`, `platform`, `timezone`, `hardwareConcurrency`, `deviceMemory`, `touchPoints`, `screen{w,h}`, `viewport{w,h}`, `devicePixelRatio`, `cookieEnabled`. In `full` mode only, optional `automationHints` lists fixed helper categories (`playwright`, `webdriver-globals`, `chromedriver-globals`, `phantom-nightmare`) from a bounded presence check of browser global names; no raw values are read, and the hint is forgeable and may be absent for stealth/OS-level automation. No form values, page text, storage contents or third-party state are read.
- `telemetryLevel="minimal"` reduces signals to `{ webdriver, language, timezone }`. `telemetryLevel="off"` sends `{ schema: 'track.v1', privacyMode: 'off', durationMs: 0, pointer: [], clicks: [], signals: {}, locale }`, without touching `navigator`/`screen`/`window`/`Intl`. The marker is client-supplied and forgeable, only reduces behavioural evidence, never bypasses answer/rate-limit/license/risk checks, and is absent in `full`/`minimal`.

Rotate drags reuse the pointer-sample path; click/sequence/pair and number-pad picks add click samples (`n` continues through clear/retry within the same attempt). Number-pad keyboard activation uses the key's centre, so a single pick has a click sample and positive duration. `off` suppresses all of them.

## Package exports

Besides the component and its types, the entry exports pure helpers:

- `src/utils.ts`: `clamp`, `clamp01`, `roundNormalized`, `toNormalizedPoint`, `toRelativePoint`, `resolveClickSamplePoint`, `slideProgressToNormalized`, `sampleTrack`, `normalizeAngle`, `shortestAngleDelta`, `pointerAngle`, `rotateAnswerAngle`
- `src/telemetry.ts`: `collectSignals`, `buildTelemetry`, `buildVerifyTelemetry`, `monotonicNow`, `isTelemetryLevel`, `normalizeTelemetryLevel`, `TELEMETRY_LEVELS`, `OFF_TELEMETRY_TIMEZONE`, `MAX_TRACK_POINTS`, `MAX_TRACK_CLICKS`
- `src/client.ts`: `normalizeApiBase`, `buildApiUrl`, `buildChallengeRequest`, `postJson`, `requestChallenge`, `requestVerify`, `REQUEST_TIMEOUT_MS`, `DEFAULT_REQUEST_TIMEOUT_MS`, `MIN_REQUEST_TIMEOUT_MS`, `MAX_REQUEST_TIMEOUT_MS`, `normalizeRequestTimeoutMs`, `normalizePostJsonTimeoutMs`
- `src/protocol.ts`: `parseImageDataUrl`, `parseChallengeResponse`, `parseVerifyResponse`, `CHALLENGE_TYPES`, `INTERACTION_KINDS`, `ANSWER_KINDS`, `isChallengeType`, `isInteractionKind`, `isAnswerKind`, `isCaptchaAnswer`, `serializeAnswer`, `BLOCKED_ERROR_CODES`, `AUTO_REFRESH_ERROR_CODES`, `TRANSPORT_ERROR_CODES`, `DEFAULT_MAX_VALUE`, `MIN_MAX_VALUE`, `MAX_MAX_VALUE`, `MIN_ROTATE_DIAMETER`, `MAX_ROTATE_DIAMETER`, `MAX_IMAGE_DATA_URL_LENGTH`
- `src/i18n.ts`: `normalizeLocale`, `isZhLocale`, `getCopy`, `getErrorMessage`, `formatCopy`, `CAPTCHA_COPY`, `DEFAULT_LOCALE`
- `src/errors.ts`: `KestrelRequestError`

## Development

```bash
npm ci
npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome
npm pack          # rebuilds and prints the tarball filename
```

`npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome` is the configured quality gate (tests including
component/jsdom tests, type checking, lint/format, coverage, a real-Chrome
Playwright suite with axe-core audits and build/dist checks). The Vitest suite
reports 175 passing tests in 15 files; the browser suite passes 11 scenarios /
375 assertions and 3 WCAG 2 A/AA axe audits (0 violations; light inline-ready,
load-error and modal-open states, Chrome 159 on Windows). Coverage is 96.12%
statements, 88.47% branches, 96.40% functions and 96.12% lines (thresholds
90/80/90/90). Current recorded sizes: ESM `88,255` bytes, UMD
`66,510` bytes, CSS `23,582` bytes. The installable tarball is produced by `npm pack` (the release artifact's exact size is recorded with that pack, not in this package README).

Outputs in `dist/`:

```text
kestrel-vue3.js         ESM bundle (Vue externalized)
kestrel-vue3.umd.cjs    UMD bundle (global KestrelVue3, Vue global external)
index.d.ts              type entry (re-exports all modules and component types)
style.css               self-contained styles (import '@hzaeonai/kestrel-vue3/style.css')
components/*.vue.d.ts   generated component declarations
```

## Protocol notes

- Request and response fields follow `apiVersion: "1.0"` unchanged.
- Missing `expiresIn` falls back to 60s for challenges and 120s for verify/`ALLOW`; malformed payloads still raise `KESTREL_BAD_RESPONSE`.
- `maxSlide` larger than `canvas.width - pieceWidth` is clamped to the room actually available in the canvas; normal server data (`maxSlide = canvas.width - pieceWidth`) is unaffected.
- Local TTL expiry behaves like `KESTREL_EXPIRED`: it emits `failed` and auto-loads a new challenge.

## License

Apache-2.0. See [LICENSE](./LICENSE). The Kestrel server is a separate commercial product.
