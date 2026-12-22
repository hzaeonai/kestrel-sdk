# API reference

**English** | [简体中文](zh-CN/API.md)

This reference covers the complete public surface of `@hzaeonai/kestrel-vue3` v2.0.1:
the component, props, events, exposed methods, state, protocol types, pure
helpers and accessibility behaviour. Wire-level details (HTTP endpoints, JSON
shapes and error statuses) are in [PROTOCOL.md](PROTOCOL.md). Integration
recipes are in [INTEGRATION.md](INTEGRATION.md) and
[LOGIN_PATTERNS.md](LOGIN_PATTERNS.md).

## Imports and exports

The package root exports the component as both the default and a named export.
The stylesheet is a separate export because component CSS is not injected at
runtime.

```ts
import KestrelCaptcha, {
  KestrelCaptcha as NamedKestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
  type ChallengeType,
} from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';
```

Package metadata: `name: "@hzaeonai/kestrel-vue3"`, `version: "2.0.1"`, license
`Apache-2.0`, `"type": "module"`. The `exports` map contains `.`, `./style.css`
and `./package.json`. `peerDependencies` contains only `vue: "^3.2.0"`; there
are no runtime dependencies. The package also publishes `main`
(`./dist/kestrel-vue3.umd.cjs`), `module` (`./dist/kestrel-vue3.js`) and `types`
(`./dist/index.d.ts`) for tools that do not read `exports`.

### Exported constants

| Constant | Value / contents |
|---|---|
| `SDK_VERSION` | `"2.0.1"` |
| `API_VERSION` | `"1.0"` |
| `DEFAULT_LOCALE` | `"zh-CN"` |
| `REQUEST_TIMEOUT_MS` | `15000` |
| `DEFAULT_REQUEST_TIMEOUT_MS` | `30000` |
| `MIN_REQUEST_TIMEOUT_MS` | `1000` |
| `MAX_REQUEST_TIMEOUT_MS` | `120000` |
| `TELEMETRY_LEVELS` | `['full', 'minimal', 'off']` |
| `OFF_TELEMETRY_TIMEZONE` | `"UTC"` |
| `MAX_TRACK_POINTS` | `256` |
| `MAX_TRACK_CLICKS` | `32` |
| `MAX_IMAGE_DATA_URL_LENGTH` | `2000000` characters per image data URL |
| `CHALLENGE_TYPES` | `['SLIDER', 'ICON_PICK', 'SOLID_PICK', 'ROTATE', 'ICON_PAIR', 'SHAPE_COUNT']` |
| `INTERACTION_KINDS` | `['slide', 'click', 'sequence-click', 'rotate', 'pair-click', 'number']` |
| `ANSWER_KINDS` | `['slide', 'click', 'sequence-click', 'rotate', 'number']` |
| `MIN_ROTATE_DIAMETER` / `MAX_ROTATE_DIAMETER` | `80` / `280` |
| `MIN_MAX_VALUE` / `DEFAULT_MAX_VALUE` / `MAX_MAX_VALUE` | `1` / `8` / `10` |
| `BLOCKED_ERROR_CODES` | Set of `KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED`, `KESTREL_LICENSE_INVALID` |
| `AUTO_REFRESH_ERROR_CODES` | Set of `KESTREL_MISMATCH`, `KESTREL_EXPIRED` |
| `TRANSPORT_ERROR_CODES` | Set of `KESTREL_NETWORK_ERROR`, `KESTREL_TIMEOUT`, `KESTREL_BAD_RESPONSE`, `KESTREL_ABORTED` |
| `CAPTCHA_COPY` | Read-only `{ 'zh-CN': CaptchaCopy, 'en-US': CaptchaCopy }` dictionaries |

## Props

`KestrelCaptchaProps` is the prop interface. Resolved defaults are applied by
`withDefaults`:

```ts
interface KestrelCaptchaProps {
  apiBase?: string;
  scene?: string;
  siteKey?: string;
  theme?: string;
  locale?: string;
  title?: string;
  showBranding?: boolean;
  mode?: CaptchaMode;
  appearance?: CaptchaAppearance;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  telemetryLevel?: TelemetryLevel;
  requestTimeoutMs?: number;
  autoLoad?: boolean;
  headers?: Record<string, string>;
}
```

| Prop | Type | Default | Details |
|---|---|---|---|
| `apiBase` | `string` | `''` | Base path of the Kestrel API. Trailing slashes are stripped; `''` or `'/'` means same-origin. `buildApiUrl` joins it with `/v1/challenge` or `/v1/verify`. |
| `scene` | `string` | `'login'` | Business scene included in every challenge request. The server binds the resulting ticket's action to this value. Keep it non-empty and use the same string on the backend. |
| `siteKey` | `string` | `undefined` | Optional site identifier. Added to the request only when truthy. |
| `theme` | `string` | `undefined` | Optional server-side visual theme id, added only when truthy. Not a CSS theme. The built-in set has ten photo themes for `SLIDER`/`ROTATE` (`ridge-dawn` default) and six studio themes for pick/pair/count (`paper-studio` default); the server ignores a missing, unknown or cross-family id and falls back to the family default. Always read the returned `challenge.theme`. |
| `locale` | `string` | `'zh-CN'` | UI and prompt language. Any `en`, `en-*` tag (case-insensitive, `_` accepted) becomes `en-US`; Chinese and every other tag become `zh-CN`. The normalized value is used for copy and sent as both `locale` and `client.language`. Changing it triggers a reload and discards the current ticket. |
| `title` | `string` | localized default | Trims the value; a non-empty value replaces the localized secondary card title (`安全验证` / `Security check`). No translation is applied. Empty/whitespace falls back to the locale default. The Aperture K header/wordmark is not changed. |
| `showBranding` | `boolean` | `true` | Shows or hides the built-in marks and the custom `brand` slot. Presentation-only. The current challenge and ticket are preserved. |
| `mode` | `'inline' \| 'modal'` | `'inline'` | Inline renders the card in place. Modal teleports a dialog to `body` when open; use the exposed `open()` / `close()`. Changing from modal to inline closes an open dialog. |
| `appearance` | `'light' \| 'dark'` | `'light'` | Selects the token set via `data-appearance`. Purely visual; changing it does not reload the challenge. |
| `preferredType` | `ChallengeType` | `undefined` | Lab/test hint sent only when provided. The server considers it only when its policy allows preference for that scene (for example the exact `demo` scene of a lab) and an eligible recipe exists; otherwise it is ignored. Omit in production login/action flows. |
| `preferredRecipe` | `string` | `undefined` | Lab/test recipe hint sent only when provided. Same scene/eligibility rules as `preferredType`; a preferred recipe must be enabled, scene-matched, runtime-enabled and risk-allowed. |
| `telemetryLevel` | `'full' \| 'minimal' \| 'off'` | `'full'` | `minimal` restricts environment signals to `webdriver`, `language` and `timezone` in both the challenge request and verify telemetry; pointer and click samples are still sent. `off` reads no environment signals and records no pointer, click or duration data. Verify telemetry carries `privacyMode: 'off'`, empty arrays and `signals: {}`; the challenge request uses `client.signals: {}` and `client.timezone: 'UTC'`. |
| `requestTimeoutMs` | `number` | `30000` | Timeout for each challenge and verify request. Finite values in the inclusive range `1000..120000` are kept; missing, non-numeric, non-finite or out-of-range values fall back to `30000`. Direct `postJson` / request-helper calls use `normalizePostJsonTimeoutMs` independently: the same range, with an omitted or invalid `timeoutMs` falling back to `15000`. |
| `autoLoad` | `boolean` | `true` | With `true`, the component loads a challenge on mount and after request-affecting prop changes. With `false`, it shows a start button; in modal mode the challenge loads when `open()` is called. |
| `headers` | `Record<string, string>` | `undefined` | Custom headers merged over the SDK's defaults (`Accept`, `Content-Type`) for challenge and verify requests. Useful for CSRF tokens. Never ship secrets in a browser. |

### Brand slot

`#brand` renders the host logo or text in the card header and replaces all built-in marks. See [Brand identity](THEMING.md#brand-identity) for an example.

### Reactivity

The component deep-watches this tuple:

```ts
[
  apiBase, scene, siteKey, theme, locale, preferredType,
  preferredRecipe, telemetryLevel, requestTimeoutMs, autoLoad, headers,
]
```

When any of these change, in-flight load/verify requests are aborted, timers and
tickets are cleared, the error and challenge state are reset, and a new
challenge loads if `autoLoad` is `true` or the modal is open. In `autoLoad: false`
inline mode it falls back to `idle`. `mode`, `appearance` and `title` do not
trigger a reload. Changing `mode` from modal to inline closes the dialog.

### Request construction

Requests use `buildChallengeRequest` and `postJson`:

- `POST` with `Accept: application/json`, `Content-Type: application/json`;
- `credentials: 'same-origin'`; `cache: 'no-store'`;
- the normalized `requestTimeoutMs` (default 30,000 ms) for both endpoint calls,
  combined with the component's abort controller for superseded requests;
- custom `headers` merged last.

`apiBase` is normalised by trimming and removing trailing slashes. If `fetch`
fails before a response, the SDK reports `KESTREL_NETWORK_ERROR`; a timeout is
`KESTREL_TIMEOUT`; an aborted request is `KESTREL_ABORTED` and is ignored by the
component. The component prop does not alter the protocol or the server's own
timeouts. Direct `postJson`, `requestChallenge` and `requestVerify` calls use
`normalizePostJsonTimeoutMs`: `timeoutMs` in `1000..120000` is kept, and an
omitted or invalid value falls back to `REQUEST_TIMEOUT_MS` (`15000`).

## Events

The component declares five emits:

```ts
interface VerifiedEvent {
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

interface FailedEvent {
  code: string;
  message: string;
}

interface CaptchaErrorEvent {
  code: string;
  message: string;
}

interface LoadedEvent {
  challengeId: string;
  type: ChallengeType;
  interaction: InteractionKind;
  prompt: ChallengePrompt;
}
```

| Event | Payload | When |
|---|---|---|
| `verified` | `VerifiedEvent` | A verify response returned `result: "PASS"` (payload includes `challengeId`, `type`) or a challenge response returned `decision: "ALLOW"` (no `challengeId`, no `type`). |
| `failed` | `FailedEvent` | A structured rejection or local expiry. `code` is the server code, or a local `KESTREL_*` code for client-side failures. `message` is localized. |
| `error` | `CaptchaErrorEvent` | A transport-level failure: network error, timeout, malformed response, or unexpected client exception. `message` is localized. |
| `loaded` | `LoadedEvent` | A challenge response was validated. `prompt` is the server prompt object, including its localized `text`. |
| `closed` | none | A modal was closed via the close button, backdrop click, Escape or `close()`. Not emitted for inline mode. |

`failed` and `error` are mutually exclusive for one failure. The component
catches failures and emits localized `message` values; raw server diagnostics
are not displayed. `verified` and `closed` are emitted once per action. The
component never logs tickets or answers.

`loaded` is not emitted for `ALLOW`: that path goes from `loading` directly to
`success` and emits `verified`.

## Exposed API

```ts
interface KestrelCaptchaExpose {
  refresh: () => Promise<void>;
  reset: () => Promise<void>;
  open: () => void;
  close: () => void;
  getState: () => KestrelCaptchaState;
  getTicket: () => string | null;
}
```

| Member | Behaviour |
|---|---|
| `refresh()` | Calls the same internal load path as the refresh button. Clears ticket, answer, errors and timers, aborts in-flight work, and requests a new challenge. Resolves after the load attempt settles. |
| `reset()` | Currently the same operation as `refresh()`. Intended for the failed-login path: discard the ticket and old answer, then load a new challenge. |
| `open()` | Modal mode only. Shows the dialog, locks body scrolling, moves focus to the card, and loads a challenge if status is `idle`, `error` or `blocked`. Calling it while already open is a no-op. |
| `close()` | Modal mode only. Ignored while open and verifying. Unlocks body scrolling, cancels an automatic retry, aborts an in-flight load (returning to `idle`) and emits `closed`. Restores focus to the element that was focused before opening. |
| `getState()` | Returns a snapshot; see below. |
| `getTicket()` | Returns the current ticket or `null`. A ticket exists only after `success` (or an `ALLOW`); a reload or reset clears it. |

### State snapshot

```ts
type CaptchaStatus = 'idle' | 'loading' | 'ready' | 'verifying'
  | 'success' | 'error' | 'blocked';

interface CaptchaErrorState {
  code: string;
  message: string;
}

interface KestrelCaptchaState {
  status: CaptchaStatus;
  challengeId: string | null;
  type: ChallengeType | null;
  interaction: InteractionKind | null;
  prompt: ChallengePrompt | null;
  ticket: string | null;
  expiresIn: number | null;
  secondsRemaining: number | null;
  error: CaptchaErrorState | null;
  answer: CaptchaAnswer | null;
}
```

The `error` snapshot is a copy; mutating it does not change component state.
`secondsRemaining` is `null` when no countdown is active, decrements once per
second while ready, and marks the pill as a warning at 10 seconds or fewer and
critical at 5 seconds or fewer. The numeric value updates every 250 ms; visible
text changes once per second.

### Lifecycle

```text
idle ──▶ loading ──▶ ready ──▶ verifying ──▶ success
  ▲         │           │           │
  │         ▼           ▼           ├──▶ error ──▶ (auto) loading for MISMATCH / EXPIRED
  └──── error / blocked ◀───────────┘
```

- `loading` shows the skeleton; `ready` enables the interaction; `verifying`
  shows the busy overlay and blocks input.
- `success` is terminal until `reset()` / `refresh()` or remount.
- A countdown reaching zero while `ready` emits `failed` with
  `KESTREL_EXPIRED`, sets `error`, and schedules an automatic new challenge.
- `KESTREL_MISMATCH` and `KESTREL_EXPIRED` from `/v1/verify` (or local expiry)
  auto-load after a random **900–1400 ms**; the old card remains visible and
  locked with a localized "loading a new challenge" message.
- `KESTREL_RISK_BLOCKED`, `KESTREL_RATE_LIMITED` and `KESTREL_LICENSE_INVALID`
  enter `blocked` and never auto-loop. Network, timeout, bad-response and other
  structured errors enter `error` and never auto-loop.
- `ALLOW` moves from `loading` to `success` and emits `verified` without
  emitting `loaded`.
- On unmount, requests are aborted, timers are cleared, body scroll is restored
  and no further state updates are dispatched.

### DOM state contract

The root `.kestrel-captcha` carries:

| Attribute / class | Values |
|---|---|
| `data-state` | `idle`, `loading`, `ready`, `verifying`, `success`, `error`, `blocked` |
| `data-kestrel-ready` | `"true"` only while a challenge is loaded and interactive; otherwise `"false"` |
| `data-locale` | Normalized `zh-CN` or `en-US` |
| `data-mode` | `inline` or `modal` |
| `data-appearance` | `light` or `dark` |
| `data-interaction` | One of the interaction kinds while a challenge exists |
| `data-challenge-type` | One of the six type ids while a challenge exists |
| class | `kestrel-captcha`, `kestrel-captcha--inline` or `--modal`, `kestrel-captcha--<status>` |

`.k-card` also receives `data-state`, `data-kestrel-ready` and `data-locale`;
`.k-canvas--rotate` also receives `is-locked` and `is-dragging`;
`.k-slider-handle` receives `is-dragging`; countdown classes are
`is-warning` / `is-danger`. See [THEMING.md](THEMING.md#class-hooks) for the full
inventory of stable selectors.

## Protocol types

These are the TypeScript shapes of the wire protocol as exported by the package.

```ts
type ChallengeType = 'SLIDER' | 'ICON_PICK' | 'SOLID_PICK' | 'ROTATE'
  | 'ICON_PAIR' | 'SHAPE_COUNT';

type InteractionKind = 'slide' | 'click' | 'sequence-click' | 'rotate'
  | 'pair-click' | 'number';

type CaptchaMode = 'inline' | 'modal';
type CaptchaAppearance = 'light' | 'dark';
type TelemetryLevel = 'full' | 'minimal' | 'off';
```

### Challenge request and response

```ts
interface ChallengePrompt {
  key: string;
  params?: Record<string, unknown>;
  text: string;
}

interface ChallengeCanvas { width: number; height: number }

interface ChallengeImages {
  background: string;
  piece?: string;
  inner?: string;
}
// Every present value is a validated embedded PNG/JPEG/WebP Base64 data URL.

interface SliderChallengeParams {
  pieceTop: number;
  pieceWidth: number;
  pieceHeight: number;
  maxSlide: number;
}

interface ChallengeParams extends Partial<SliderChallengeParams> {
  maxClicks?: number;
  diameter?: number;   // 80..280
  maxValue?: number;   // 1..10, default 8
}

interface ChallengeData {
  apiVersion: '1.0';
  decision: 'CHALLENGE';
  protocolVersion?: string;
  challengeId: string;
  type: ChallengeType;
  theme?: string;
  prompt: ChallengePrompt;
  interaction: InteractionKind;
  canvas: ChallengeCanvas;
  images: ChallengeImages;
  params?: ChallengeParams;
  expiresIn: number;
}

interface AllowData {
  apiVersion: '1.0';
  decision: 'ALLOW';
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

type ChallengeResponse = ChallengeData | AllowData;

interface VerifySuccessResponse {
  apiVersion: '1.0';
  result: 'PASS';
  ticket: string;
  expiresIn: number;
}
```

`ChallengeData` mirrors the wire response after validation. `params` fields that
are not recognized are dropped by `parseChallengeResponse`. `maxClicks` is a
positive integer; `pair-click` is normalized to 2 and `number` gets a default
`maxValue` of 8. `expiresIn` is always a positive number in the parsed value
(fallback 60 for challenge, 120 for `ALLOW` / `PASS`).

### Client descriptor and telemetry

```ts
interface ClientSignals {
  webdriver?: boolean;
  languages?: string[];
  language?: string;
  platform?: string;
  timezone?: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  touchPoints?: number;
  screen?: { w: number; h: number };
  viewport?: { w: number; h: number };
  devicePixelRatio?: number;
  cookieEnabled?: boolean;
  /** Optional fixed automation-helper categories observed in full telemetry; never raw values. */
  automationHints?: string[];
}

interface ClientDescriptor {
  sdkVersion: string;
  timezone: string;
  language: string;
  signals: ClientSignals;
}

interface ChallengeRequest {
  apiVersion: '1.0';
  scene: string;
  siteKey?: string;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  locale: string;
  theme?: string;
  client: ClientDescriptor;
}

interface TrackPoint { x: number; y: number; t: number }
interface TrackClick { x: number; y: number; t: number; n: number }

interface Telemetry {
  schema: 'track.v1';
  /** Present only when telemetryLevel === 'off'. */
  readonly privacyMode?: 'off';
  durationMs: number;
  pointer: TrackPoint[];
  clicks: TrackClick[];
  signals: ClientSignals;
  locale: string;
}

interface VerifyRequest {
  apiVersion: '1.0';
  challengeId: string;
  answer: CaptchaAnswer;
  telemetry: Telemetry;
}

interface ApiErrorPayload {
  apiVersion?: string;
  code?: string;
  message?: string;
  requestId?: string;
}
```

All `ClientSignals` fields are optional because `collectSignals('off')` returns
`{}` without reading environment APIs. `full` and `minimal` populate the fields
listed in [PROTOCOL.md](PROTOCOL.md#client-signals); only `full` may include the
optional `automationHints` category list. `privacyMode: 'off'` is present only on
`off` verify telemetry and never on `full`/`minimal` telemetry or challenge
requests. It is client-supplied and forgeable; it marks an explicit privacy
opt-out, not authentication.

### Answers

```ts
interface SlideAnswer {
  kind: 'slide';
  x: number;                         // 0..10000
}

interface ClickAnswer {
  kind: 'click';
  points: NormalizedPoint[];         // 1 or 2 points in SDK validation
}

interface SequenceClickAnswer {
  kind: 'sequence-click';
  points: NormalizedPoint[];         // 1..8 points
}

interface RotateAnswer {
  kind: 'rotate';
  angle: number;                     // integer 0..359, clockwise
}

interface NumberAnswer {
  kind: 'number';
  value: number;                     // integer 1..10 in SDK validation
}

interface NormalizedPoint { x: number; y: number }

type CaptchaAnswer =
  | SlideAnswer
  | ClickAnswer
  | SequenceClickAnswer
  | RotateAnswer
  | NumberAnswer;

type AnswerKind = CaptchaAnswer['kind'];
```

`isCaptchaAnswer` enforces integers where required, normalized `0..10000`
coordinates, `click` lengths 1–2, `sequence-click` lengths 1–8, rotate angle
`0..359`, and number values `1..10`. `serializeAnswer` returns detached plain
objects and throws `KestrelRequestError` with code `KESTREL_BAD_REQUEST` for
invalid input.

All exported type names: `ChallengeType`, `InteractionKind`, `CaptchaStatus`,
`CaptchaMode`, `CaptchaAppearance`, `TelemetryLevel`, `NormalizedPoint`,
`RelativePoint`, `TrackPoint`, `TrackClick`, `SlideAnswer`, `ClickAnswer`,
`SequenceClickAnswer`, `RotateAnswer`, `NumberAnswer`, `CaptchaAnswer`,
`AnswerKind`, `ClientSignals`, `ClientDescriptor`, `ChallengePrompt`,
`ChallengeCanvas`, `ChallengeImages`, `SliderChallengeParams`,
`ChallengeParams`, `ChallengeData`, `AllowData`, `ChallengeResponse`,
`VerifySuccessResponse`, `ChallengeRequest`, `Telemetry`, `VerifyRequest`,
`ApiErrorPayload`, `VerifiedEvent`, `FailedEvent`, `CaptchaErrorEvent`,
`LoadedEvent`, `CaptchaErrorState`, `KestrelCaptchaState`,
`KestrelCaptchaProps`, `KestrelCaptchaExpose`, `PointerSample`, `ClickSample`,
`SupportedLocale`, `CaptchaCopy`, `ChallengeRequestOptions`, `PostJsonOptions`,
`TelemetryInput`, `VerifyTelemetryInput`, `RectLike`, `ClickSampleEventLike`
and `KestrelRequestErrorOptions`.

## Functions and helpers

Every function below is exported from the package root and can be imported with
a type-only import where appropriate.

### Request helpers (`client`)

```ts
function normalizeApiBase(apiBase?: string | null): string;
function buildApiUrl(apiBase: string | null | undefined, path: string): string;
function normalizeRequestTimeoutMs(value: unknown): number;
function normalizePostJsonTimeoutMs(value: unknown): number;
function buildChallengeRequest(options: ChallengeRequestOptions): ChallengeRequest;
function postJson<T = unknown>(url: string, body: unknown, options?: PostJsonOptions): Promise<T>;
function requestChallenge(apiBase: string, request: ChallengeRequest, options?: PostJsonOptions): Promise<unknown>;
function requestVerify(apiBase: string, request: VerifyRequest, options?: PostJsonOptions): Promise<unknown>;
```

`ChallengeRequestOptions` has `scene` (required), optional `locale`, `siteKey`,
`theme`, `preferredType`, `preferredRecipe` and `telemetryLevel`.
`PostJsonOptions` is `{ headers?: Record<string, string>; signal?: AbortSignal;
timeoutMs?: number }`. `postJson`, `requestChallenge` and `requestVerify`
validate `timeoutMs` with `normalizePostJsonTimeoutMs(value)`: finite numbers in
`1000..120000` inclusive are kept, while an omitted or invalid value (for
example 0, a negative number, NaN, Infinity, a string or an out-of-range value)
falls back to `REQUEST_TIMEOUT_MS` (`15000`). `normalizeRequestTimeoutMs(value)`
is the component's prop normalizer: it keeps the same range and otherwise
returns `DEFAULT_REQUEST_TIMEOUT_MS` (`30000`). The two normalizers are separate,
so the component and direct helpers each keep their own fallback.

`buildChallengeRequest` normalizes the locale and uses the resulting value for
both `request.locale` and `request.client.language`. It collects signals with
`collectSignals(options.telemetryLevel ?? 'full')`, always adds
`sdkVersion: "2.0.1"`, and includes optional fields only when the supplied value
is truthy. With `telemetryLevel: 'off'`, `client.signals` is `{}`, no
environment API is touched, `client.timezone` is the fixed placeholder `"UTC"`,
and there is no `automationHints` or `privacyMode` property. For example:

```ts
const body = buildChallengeRequest({ scene: 'login', locale: 'en-GB', siteKey: 'portal' });
// {
//   apiVersion: '1.0',
//   scene: 'login',
//   locale: 'en-US',
//   siteKey: 'portal',
//   client: {
//     sdkVersion: '2.0.1',
//     timezone: 'Asia/Shanghai',
//     language: 'en-US',
//     signals: { /* full signal set, plus the normalized request language */ }
//   }
// }
```

`requestChallenge` / `requestVerify` are thin wrappers that join `apiBase` with
`/v1/challenge` / `/v1/verify` and call `postJson`. They return raw JSON; use
`parseChallengeResponse` / `parseVerifyResponse` to validate.

### Protocol helpers (`protocol`)

```ts
function isRecord(value: unknown): value is Record<string, unknown>;
function isChallengeType(value: unknown): value is ChallengeType;
function isInteractionKind(value: unknown): value is InteractionKind;
function isAnswerKind(value: unknown): value is AnswerKind;
function parseImageDataUrl(value: unknown): string | undefined;
function parseChallengeResponse(payload: unknown): ChallengeResponse;
function parseVerifyResponse(payload: unknown): VerifySuccessResponse;
function isCancelledError(error: unknown): boolean;
function isCaptchaAnswer(value: unknown): value is CaptchaAnswer;
function serializeAnswer(answer: CaptchaAnswer): CaptchaAnswer;
```

- `parseImageDataUrl` accepts only lowercase `data:image/png;base64,`,
  `data:image/jpeg;base64,`, `data:image/jpg;base64,` (normalized to
  `image/jpeg`) and `data:image/webp;base64,`. The Base64 payload must be
  non-empty, standard padded Base64, a multiple of four characters, canonical
  in its unused trailing bits and free of whitespace or control characters.
  Each complete data URL is limited to `MAX_IMAGE_DATA_URL_LENGTH` (2,000,000)
  characters. Remote and protocol-relative URLs, `javascript:`, SVG/HTML
  data URLs, `data:text`, malformed Base64 and overlong values return
  `undefined`. The function returns a canonical rebuilt string, never the raw
  input.
- `parseChallengeResponse` throws `KestrelRequestError` with code
  `KESTREL_BAD_RESPONSE` and `transport: true` for invalid payloads. The full
  validation rules are in [PROTOCOL.md](PROTOCOL.md#sdk-side-response-validation).
  `background` must pass `parseImageDataUrl`; optional `piece` and `inner`,
  when present and not `null`, must pass it too. A failure throws a generic
  `KESTREL_BAD_RESPONSE` without echoing the untrusted image string. The
  component binds every `<img :src>` to a validated `images` entry and uses no
  `v-html`.
- `parseVerifyResponse` requires `result === "PASS"` and a non-empty `ticket`;
  missing `expiresIn` falls back to 120.
- `isCancelledError` is true only for a `KestrelRequestError` with code
  `KESTREL_ABORTED`.
- `serializeAnswer` returns a new plain object containing only normalized
  fields and rejects invalid answers with a non-transport `KESTREL_BAD_REQUEST`.

### Telemetry helpers (`telemetry`)

```ts
function monotonicNow(): number;
function isTelemetryLevel(value: unknown): value is TelemetryLevel;
function normalizeTelemetryLevel(value: unknown): TelemetryLevel;
function collectSignals(level?: TelemetryLevel): ClientSignals;
function buildTelemetry(input: TelemetryInput): Telemetry;
function buildVerifyTelemetry(input: VerifyTelemetryInput): Telemetry;

interface TelemetryInput {
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  signals: ClientSignals;
  locale: string;
  endTime?: number;
  level?: TelemetryLevel;
}

interface VerifyTelemetryInput {
  level: TelemetryLevel;
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  locale: string;
  endTime?: number;
}
```

`monotonicNow` uses `performance.now()` when available, otherwise `Date.now()`.
`TELEMETRY_LEVELS` is `['full', 'minimal', 'off']`; `isTelemetryLevel` is its
runtime guard. `normalizeTelemetryLevel` preserves exact `'off'` and `'minimal'`
values and falls back to `'full'` for anything else, so an explicit `off` is
never upgraded. `collectSignals('off')` returns `{}` before touching
`navigator`, `screen`, `window` or `Intl`; `full` and `minimal` return the
objects described in [PROTOCOL.md](PROTOCOL.md#client-signals).

`buildTelemetry` computes a rounded non-negative `durationMs` (at least 1 ms
once a non-negative-clock interaction has started), samples `pointer` to 256
points (keeping the first and last) and keeps the latest 32 `clicks`. It never
mutates its input. `level: 'off'` returns
`{ schema: 'track.v1', privacyMode: 'off', durationMs: 0, pointer: [], clicks: [],
signals: {}, locale }` without reading the clock, regardless of the supplied
buffers. `full` and `minimal` results contain no `privacyMode`.
`buildVerifyTelemetry` collects signals at submission time for `full`/`minimal`
and returns the same empty opt-out payload for `off` without calling
`collectSignals`. `endTime` is an injectable clock for deterministic tests.

### Utility helpers (`utils`)

```ts
function clamp(value: number, min: number, max: number): number;
function clamp01(value: number): number;
function roundNormalized(progress: number): number;
function toNormalizedPoint(clientX: number, clientY: number, rect: RectLike): NormalizedPoint;
function toRelativePoint(clientX: number, clientY: number, rect: RectLike): RelativePoint;
function resolveClickSamplePoint(
  event: ClickSampleEventLike,
  rootRect: RectLike | null | undefined,
  targetRect?: RectLike | null,
): RelativePoint;
function slideProgressToNormalized(progress: number): number;
function sampleTrack<T>(points: readonly T[], maxPoints?: number): T[];
function normalizeAngle(angle: number): number;
function shortestAngleDelta(from: number, to: number): number;
function pointerAngle(centerX: number, centerY: number, clientX: number, clientY: number): number;
function rotateAnswerAngle(angle: number): number;
```

`RectLike` is `{ left: number; top: number; width: number; height: number }`.
These are the pure coordinate, sampling and angle calculations used by the
interactions. `clamp01` maps non-finite values to 0 or 1; `toRelativePoint`
clamps to the rectangle; `toNormalizedPoint` rounds to integers `0..10000`;
`pointerAngle` is clockwise in screen space; `rotateAnswerAngle` rounds into
`0..359`. `resolveClickSamplePoint` uses the pointer coordinates for real
clicks. For keyboard/screen-reader activation (`detail === 0`), it uses the
centre of the activated key when both rectangles are measurable, falling back
to the root centre. `ClickSampleEventLike` is
`{ detail?: number; clientX?: number; clientY?: number }`.

### Localization helpers

```ts
type SupportedLocale = 'zh-CN' | 'en-US';

function normalizeLocale(locale?: string): SupportedLocale;
function isZhLocale(locale?: string): boolean;
function getCopy(locale?: string): CaptchaCopy;
function getErrorMessage(code: string, locale?: string, serverMessage?: string): string;
function formatCopy(template: string, values: Record<string, string | number>): string;
```

- `normalizeLocale`: `en`, `en-*` → `en-US`; everything else (including `zh-*`,
  empty, missing and unknown) → `zh-CN`.
- `isZhLocale`: true when the normalized locale is `zh-CN`.
- `getCopy`: returns the full `CaptchaCopy` dictionary for the locale.
- `getErrorMessage`: maps a known protocol code or HTTP fallback to localized
  copy and falls back to a localized generic message. The third parameter exists
  for backward compatibility and is deliberately ignored — unknown server
  diagnostics are never rendered.
- `formatCopy`: replaces `{name}` placeholders from the supplied values.

`CaptchaCopy` includes `title`, `start`, `startHint`, `loading`, `verifying`,
`refresh`, `close`, `retry`, `clear`, `successTitle`, `successHint`,
`allowSuccessHint`, `slideLabel`, `slideHint`, `clickHint`, `sequenceHint`,
`sequenceProgress`, `rotateLabel`, `rotateHint`, `rotateAngle`, `pairLabel`,
`pairHint`, `pairProgress`, `numberLabel`, `numberHint`, `numberKeyLabel`,
`seconds`, `timerLabel`, `autoRetrying`, `protectedBy`, `brand`, `keyboardHint`,
`imageLabelFallback`, `errorTitle`, `errorRetryHint`, `idleHint` and
`progressLabel`. `CAPTCHA_COPY` exposes both complete dictionaries read-only.

### Errors (`errors`)

```ts
class KestrelRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly transport: boolean;
  constructor(code: string, message: string, options?: KestrelRequestErrorOptions);
}

interface KestrelRequestErrorOptions {
  status?: number;
  requestId?: string;
  transport?: boolean;
  cause?: unknown;
}
```

`code` is either a protocol code or an SDK-local `KESTREL_*` code. `transport`
is true for network, timeout, abort and malformed-response failures. The
component emits `error` for transport failures and `failed` for structured
rejections. The original exception, when present, is attached as `cause`.

## Accessibility

Accessibility behaviour is built into the component templates and styles:

- **Semantics.** The inline card is a `<section role="region">` labelled by its
  title. The modal card is `role="dialog"` with `aria-modal="true"` and the same
  title label. `aria-busy` is set while loading or verifying. The prompt is
  announced with `aria-live="polite"`.
- **Slider.** The handle is a focusable `role="slider"`, `aria-orientation="horizontal"`,
  `aria-valuemin="0"`, `aria-valuemax="10000"`, rounded `aria-valuenow` and a
  percentage `aria-valuetext`. Arrow Left/Right change progress by 1% (Shift:
  2%), Home/End jump to 0%/100%, Enter/Space submit. Dragging works with pointer
  and touch; releasing below 2% snaps back without submitting.
- **Rotate.** The canvas is a focusable `role="slider"` with `aria-valuemin="0"`,
  `aria-valuemax="359"` and localized `aria-valuetext`. Arrow keys rotate 2°
  (Shift: 10°), Home resets, Enter/Space submit. A pointer drag must turn at
  least 2° before release submits.
- **Click, sequence and pair.** The canvas is `role="img"` labelled with the
  prompt and described by a keyboard hint. Arrow keys move a visible target
  cursor by 2% of the canvas (Shift: 5%), Enter/Space confirms. The hit area is
  the canvas itself; the keyboard cursor is the accessible fallback for users
  who cannot aim a pointer.
- **Number pad.** A labelled `role="group"` of native buttons with a localized
  `aria-label` such as `"Number N"`; choosing a key submits immediately and
  records a click sample (for keyboard activation, at the key's centre).
- **Focus.** `:focus-visible` uses a 2px outline in `--kst-focus` plus, where
  defined, the `--kst-focus-ring` halo. Disabled controls are removed from the
  tab order. Modal mode moves focus to the card, loops Tab/Shift+Tab inside the
  dialog, closes on Escape unless verifying, closes on backdrop click, locks
  body scrolling and restores focus to the previously focused element.
- **Live regions and alerts.** Errors use `role="alert"`; success uses
  `role="status"` with `aria-live="polite"`; progress lines are polite live
  regions; the countdown uses `role="timer"` with `aria-live="off"` and a
  localized `aria-label`.
- **Motion and sizing.** `prefers-reduced-motion: reduce` collapses animations
  and transitions. The slider handle is 48×40px in a 48px rail; icon buttons are
  36px; number keys are at least 46px (44px at 380px viewport width). The card
  is at most 420px wide.
- **Testing.** The automated suite includes template checks, localized-copy
  checks and jsdom component tests. Treat the statements above as
  implementation guarantees of the templates and test with your own
  assistive-technology matrix; see [FAQ.md](FAQ.md#what-is-the-test-and-browser-support-status)
  for the current release gate.

## Related documents

- [PROTOCOL.md](PROTOCOL.md) — HTTP requests, responses, telemetry limits, error
  codes, tickets and versioning.
- [INTEGRATION.md](INTEGRATION.md) — setup, login flow, backend example, modal
  mode, SSR.
- [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) — inline vs deferred modal login and
  Passkey/MFA/SSO/sensitive-action integration strategies.
- [THEMING.md](THEMING.md) — tokens, class hooks, dark appearance and sizing.
- [FAQ.md](FAQ.md) — troubleshooting.
