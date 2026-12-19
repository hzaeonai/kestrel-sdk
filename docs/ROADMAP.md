# Roadmap

**English** | [简体中文](zh-CN/ROADMAP.md)

> This is a list of ideas under consideration, **not a commitment or a schedule**.
> Items may change, slip or never happen. Nothing here is a promised feature.
> Version 1.0.0 is the current release; see [CHANGELOG.md](../CHANGELOG.md).

The SDK is deliberately small: a Vue 3 browser component for the Kestrel `/v1`
protocol. The Kestrel server — challenge generation, answer verification, risk
policy, ticket storage and licensing — is a separately licensed product and its
roadmap is not covered here.

## How priorities are chosen

Ideas are weighed by how many integrators they unblock, whether they keep the
package dependency-free and accessible, and whether they can be implemented
without weakening the boundary between client and server. Bug reports with a
reproduction usually move faster than feature requests.

## Areas under consideration

### Examples and guides

- More framework-specific recipes (for example client-only Nuxt plugin wiring
  with typed global components, and a full UMD page).
- Additional theming examples (dark brand overrides, density variations) and a
  note on designing around `prefers-reduced-motion`.
- A short migration guide template for future major SDK versions.

### Developer ergonomics

- A way to configure the request timeout on the component. Today it is fixed at
  15 seconds in the component path; the exported `postJson` helper already
  accepts `timeoutMs`.
- Small, optional helpers around the existing pure functions, if real
  integrations show a repeated need.
- Clearer state information for host UIs that want to render their own status
  outside the widget. The current DOM contract already exposes `data-state` and
  `getState()`.

### Accessibility and testing

- Browser-based component tests (the current suite is unit tests in Node).
- Automated accessibility checks plus a documented manual assistive-technology
  test matrix. Current templates are designed for keyboard and screen-reader
  use, but no browser accessibility audit is run in CI.
- More coverage for touch/pointer edge cases across mobile browsers.

### Localization

- Contributions of additional locale dictionaries are welcome as a proposal;
  only `zh-CN` and `en-US` ship today. A new locale must cover every visible
  string and accessible label consistently.
- Better contributor notes for checking copy parity between dictionaries.

### Packaging and distribution

- Publishing to a public npm registry when the release process supports it.
  Today the only supported delivery is the release tarball and builds from
  source; there is no registry release to install from.
- Reproducible-build and release-provenance notes for maintainers.

## Not planned by the maintainers

- React, Vue 2, Angular or Svelte wrappers. The `/v1` protocol is documented so
  others can build clients, but this repository ships only the Vue 3 component.
- An offline solver, answer oracle, captcha bypass or any feature that removes
  the server from verification.
- Server-side functionality (challenge generation, risk decisions, ticket
  consumption or licensing) inside this Apache-2.0 repository.
- Remote fonts, third-party analytics, CDN-hosted assets or runtime
  dependencies.
- Public promises about private roadmap timing or commercial terms.

## Suggesting an item

Open a feature request with the use case, the API shape you would expect, and
any compatibility or server-protocol implications. See
[CONTRIBUTING.md](../CONTRIBUTING.md) and the feature-request issue form. For
security reports, use [SECURITY.md](../SECURITY.md) instead.
