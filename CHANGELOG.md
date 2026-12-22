# Changelog

All notable changes to the Kestrel Vue and Web SDKs are recorded here. The project follows
[Semantic Versioning](https://semver.org/) for the package API and documents the
wire protocol separately in [docs/PROTOCOL.md](docs/PROTOCOL.md).


## 2.0.1

- Align the Vue package and reported SDK versions.
- Add the Web SDK for HTML, React, Next.js, Angular, and Svelte. Both packages share the challenge component and the `/v1` protocol.
- Ship the notice and source repository metadata alongside the package license.
- Build the npm tarball from a matching Git tag and attach the same tarball to the GitHub Release.

## 2.0.0

- Published `@hzaeonai/kestrel-vue3` to npm. Use the new package name for component and stylesheet imports. The component API and `/v1` HTTP protocol remain compatible.

## 1.1.0

- Added `showBranding` and the `brand` slot. Branding is visible by default. Hosts can hide every mark or show a logo or text of their own in the header while keeping the verification title and controls.

_Updated 2026-12-20._

### Diagrams and timeout normalization

- Regenerated the public backend-contract diagram (en/zh-CN): a cold gray/white 2880 px-wide 2× RGBA sequence with three swimlanes (browser Vue/SDK, your backend, Kestrel server) and seven messages — challenge → CHALLENGE/ALLOW + ticket → verify → PASS + `kt_` ticket → business request + credentials + ticket → `verifyTicket(ticket, scene)` atomic consume/check → business result / Retry-Remaining. Its only footer is a compact two-line technical budget note (default `retryableAttempts=1`, login example 3, only a final 401 with remaining budget restores the same ticket, `verifyTicket` always strictly single-use). No poster styling, slogans, plate/page numbers or marketing footnotes; the layout audit reports 0 warnings.
- Added exported `normalizePostJsonTimeoutMs(value)`: direct `postJson` and endpoint helpers keep `timeoutMs` in the inclusive 1000..120000 ms range and fall back to **15000 ms** for an omitted or invalid value (0, negative, NaN, Infinity, string, out of range). The component `normalizeRequestTimeoutMs` still falls back to 30000 ms. `request.test.ts` adds the invalid-`postJson`-timeout fallback case (now 14 tests there; **175 tests / 15 files** total). Docs/API and README export lists include the helper.

### Security and UX

- Added a strict challenge-image allowlist: only embedded PNG/JPEG/WebP Base64
  data URLs are accepted (`image/jpg` normalizes to `image/jpeg`), with
  canonical Base64 checks, no whitespace/control characters, a non-empty
  payload and a 2,000,000-character per-image cap. Remote/protocol-relative
  URLs, `javascript:`, SVG/HTML and `data:text` values, malformed inputs and
  overlong values now fail with a generic transport `KESTREL_BAD_RESPONSE`
  without echoing the input. Every `<img :src>` is bound to validated `images`;
  templates use no `v-html`.
- Added `telemetryLevel="off"` with `TELEMETRY_LEVELS`, `isTelemetryLevel` and
  `normalizeTelemetryLevel`. `off` reads no `navigator`/`screen`/`window`/
  `Intl` values and collects no pointer, click or duration data. Challenge
  requests send `client.signals: {}`, no `automationHints` and the `UTC`
  timezone placeholder; verify telemetry keeps `track.v1` with `privacyMode:
  "off"`, `durationMs: 0`, empty samples and `signals: {}`. The marker is
  forgeable and only reduces behavioural evidence; answer, rate-limit, license
  and other risk checks still apply. `full`/`minimal` never include it.
- Added `requestTimeoutMs` (component default `30000`, valid `1000..120000`,
  invalid values fall back to `30000`) for challenge and verify requests, with
  `DEFAULT_REQUEST_TIMEOUT_MS`, `MIN_REQUEST_TIMEOUT_MS`,
  `MAX_REQUEST_TIMEOUT_MS` and `normalizeRequestTimeoutMs`. Direct helper
  calls without `timeoutMs` fall back to `15000` ms (explicitly validated by
  `normalizePostJsonTimeoutMs` in the current round).
- `SHAPE_COUNT` number-pad activation now emits a click sample before
  submission, using the pointer position or the activated key's centre for
  keyboard activation; `full`/`minimal` submissions therefore carry a click
  and positive `durationMs`. `off` still records neither.
- Exported `parseImageDataUrl`, `resolveClickSamplePoint`, `buildVerifyTelemetry`
  and `MAX_IMAGE_DATA_URL_LENGTH`; `ClientSignals` fields are optional so `off`
  can send `{}`.
- Documented login ticket semantics: starter `@KestrelProtected` defaults to
  `retryableAttempts=1` (strict single use), the login example configures `3`,
  and `KestrelVerifier.verifyTicket` stays strict. Only a final HTTP 401 with
  unexpired remaining budget restores the same ticket; the starter response
  exposes `X-Kestrel-Ticket-Retry-Remaining`. Added
  `docs/LOGIN_PATTERNS.md` (and its Chinese mirror) for inline, deferred modal
  and other sign-in strategies.

### Tooling and documentation

- Added component/jsdom test coverage, shared click-pad and dialog/session
  composables, click-interaction de-duplication, and lint/format/coverage
  quality scripts. Added Playwright-core real-Chrome browser tests (11
  scenarios / 375 assertions) and axe-core WCAG 2 A/AA audits (three light
  states, 0 violations on the recorded run). Run the repository quality gate with
  `npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome`.
- Updated the API, protocol, FAQ, integration, roadmap, npm package README and
  Vue quickstart docs/examples for image validation, telemetry `off`, timeout,
  number-pad telemetry and the bounded ticket retry header.

### Changed

- Refined the **Aperture K** mark to a rounded ink stem with sweeping cobalt/ink wing blades and a circular aperture cut, then synchronized the SDK `BrandMark` light/dark SVG paths and widget header/footer wordmark (Geist 740) with the site and exported brand assets. Rebuilt and repacked the widget screenshots and SDK README banner (`docs/screenshots/en/sdk-banner.png`, `docs/screenshots/zh-CN/sdk-banner.png`).
- Replaced the provisional card branding with the official **Aperture K**
  identity. The header now shows the Aperture K inline SVG, the lowercase
  `kestrel` wordmark (`kestrel 锐识` in Chinese) and a divider before the
  localized secondary title (`安全验证` / `Security check`). The footer repeats
  the small Aperture K wordmark. A custom `title` changes only the secondary
  title; the brand lockup is separate and no longer shares a text container with
  the page heading. Props, events and exposed methods are unchanged.
- Expanded source JSDoc/TSDoc comments without runtime behavior changes.
- Clarified in the README, FAQ, API, protocol and theming guides that `theme` is
  a server-side image theme (ten photo themes for `SLIDER`/`ROTATE`, six studio
  themes for pick/pair/count; the server falls back to the family default and
  its returned `theme` is authoritative), and that `preferredType` /
  `preferredRecipe` are lab hints considered only where the server enables
  preference for that scene and the requested recipe/type is eligible.

### Verification

- 175 tests in 15 files pass with the final
  sources; the quality gate is `npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome`. Measured release
  sizes: ESM `88,255` bytes, UMD `66,510` bytes, CSS
  `23,582` bytes, tarball `77,464`. The browser suite passes 11 scenarios
  / 375 assertions plus 3 axe audits (0 violations) on Chrome 159 / Node 24.16
  (Windows); coverage is 96.12% statements, 88.47% branches, 96.40% functions
  and 96.12% lines. Firefox/Safari, dark-theme axe states and a manual
  assistive-technology matrix remain uncovered. The bundled widget
  screenshots are regenerated.

## 1.0.0

The first public release of the Kestrel Vue 3 SDK. Protocol `apiVersion: "1.0"`,
package version `1.0.0`, Apache-2.0.

### Added

- `KestrelCaptcha` Vue 3 component with six server-driven challenge types:
  `SLIDER`, `ICON_PICK`, `SOLID_PICK`, `ROTATE`, `ICON_PAIR` and `SHAPE_COUNT`.
- Six interactions: slide, single click, ordered sequence click, rotate,
  identical-pair click and a number keypad.
- Inline and modal modes with exposed `refresh()`, `reset()`, `open()`,
  `close()`, `getState()` and `getTicket()` methods.
- Props `apiBase`, `scene`, `siteKey`, `theme`, `locale`, `title`, `mode`,
  `appearance`, `preferredType`, `preferredRecipe`, `telemetryLevel`,
  `autoLoad` and `headers`.
- Events `verified`, `failed`, `error`, `loaded` and `closed` with typed
  payloads.
- Localized widget copy and accessible labels for `zh-CN` and `en-US`; locale
  normalization (`en*` → `en-US`, everything else → `zh-CN`) and matching
  server prompt language.
- Kestrel UI 2.0 visual system: white card, gray/blue palette, soft elevation,
  light and dark token sets, overrideable `--kst-*` CSS custom properties and
  stable class hooks. Styles are self-contained; no remote fonts, images, CDNs
  or runtime dependencies.
- `track.v1` interaction telemetry with at most 256 pointer samples and the
  latest 32 click samples; `telemetryLevel="minimal"` reduces environment
  signals to `webdriver`, `language` and `timezone`.
- Lifecycle handling: 15-second request timeout, abort-on-change epoch guards,
  automatic replacement after mismatch or expiry (900–1400 ms), and explicit
  non-looping retry states for risk, rate-limit, license, network and malformed
  response errors.
- Accessibility: slider roles and value text, keyboard targeting for click
  interactions, native keypad buttons, focus visible styles, modal focus trap
  and focus restoration, live regions, `prefers-reduced-motion` support.
- TypeScript declarations for every export; ESM and UMD bundles; a separate
  `style.css` export.
- Exported pure helpers for request building, response parsing, answer
  validation, telemetry construction, geometry, normalization and localization.
- English and Chinese developer documentation, a Vite + Vue quickstart example,
  issue forms, a pull-request template, and a CI workflow covering Node 20.x,
  22.x and 24.x.
- Unit test suite: 76 tests across 6 files covering protocol and client
  behavior, request construction, telemetry, utilities, localization and
  template audits.

### Security

- The SDK never reads form values, page text, storage contents or third-party
  state, makes no third-party network calls, and never logs tickets or answers.
- Unknown server diagnostics are not rendered; error copy is selected by code
  from localized dictionaries.
- Client-side validation is treated as a safety and UX measure; answer
  correctness, risk decisions, rate limits, ticket issuance/consumption and
  licensing remain server-enforced.

### Notes

- The Kestrel server is a separately licensed self-hosted product and is not
  included in this repository.
- There is no public npm registry release for 1.0.0; consume the release tarball
  or build from source.
- On a platform failure (wrong password, network error), the backend may have
  consumed the ticket; call `reset()` and obtain a new one before retrying.
