# Changelog

All notable changes to `@kestrel/vue3` are recorded here. The project follows
[Semantic Versioning](https://semver.org/) for the package API and documents the
wire protocol separately in [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Unreleased

_Updated 2026-12-19._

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

- 75 unit tests in 6 files, `typecheck`, `build` and `pack` pass
  with the final sources; the bundled widget screenshots are regenerated.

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
- Unit test suite: 75 tests across 6 files covering protocol and client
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
