# Kestrel Vue 3 SDK documentation

**English** | [简体中文](zh-CN/README.md)

Start with the [project README](../README.md) for the feature overview, install,
quick start and API summary. These guides go deeper.

| Guide | Read it for |
|---|---|
| [API.md](API.md) | Complete props, events, exposed methods, state, protocol types, exported helpers and accessibility notes. |
| [INTEGRATION.md](INTEGRATION.md) | Vanilla and Vue 3 setup, login flow, backend ticket consumption, modal mode, locale, title, appearance, UMD and Nuxt/SSR mounting. |
| [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) | Inline vs submit-then-modal login, Passkey/WebAuthn, MFA/OTP, SSO/OIDC, sensitive actions, agent grants, ticket retry boundaries and accessibility. |
| [THEMING.md](THEMING.md) | The Aperture K widget header/footer and title separation, every `--kst-*` token with light and dark defaults, sizing, dark appearance, reduced motion, brand overrides and stable class hooks. |
| [PROTOCOL.md](PROTOCOL.md) | The `/v1` HTTP protocol: challenge request, theme families and preference hints, six response shapes, verify request, `track.v1` telemetry, errors, tickets, sample flows and versioning. |
| [FAQ.md](FAQ.md) | Troubleshooting installation, CORS, mixed content, load failures, 403/429, image URLs, timeouts, telemetry off, locale, SSR and ticket reuse. |
| [ROADMAP.md](ROADMAP.md) | Ideas under consideration — not commitments. |
| [examples/README.md](../examples/README.md) | Running the Vite + Vue quickstart against a Kestrel server. |

Project files:

- [CHANGELOG.md](../CHANGELOG.md) — release history.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — development workflow and review checklist.
- [SECURITY.md](../SECURITY.md) — private vulnerability reporting.
- [SUPPORT.md](../SUPPORT.md) — where to get help.
- [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) — community expectations.
- [NOTICE](../NOTICE) — trademarks and bundled assets.
- [LICENSE](../LICENSE) — Apache License 2.0.

## Language coverage

Every developer guide has a Chinese mirror under [`docs/zh-CN/`](zh-CN/README.md):
[API.md](zh-CN/API.md), [INTEGRATION.md](zh-CN/INTEGRATION.md),
[LOGIN_PATTERNS.md](zh-CN/LOGIN_PATTERNS.md), [THEMING.md](zh-CN/THEMING.md),
[PROTOCOL.md](zh-CN/PROTOCOL.md),
[FAQ.md](zh-CN/FAQ.md) and [ROADMAP.md](zh-CN/ROADMAP.md). The two READMEs are
[README.md](../README.md) and [README.zh-CN.md](../README.zh-CN.md); the example
guide is available as [examples/README.md](../examples/README.md) and
[examples/README.zh-CN.md](../examples/README.zh-CN.md).

Screenshots referenced by the READMEs and guides live in
`docs/screenshots/en/` and `docs/screenshots/zh-CN/` as
`widget-slider.png`, `widget-rotate.png`, `widget-pair.png`, `widget-count.png`,
`widget-success.png` and `widget-error.png`. Use the directory that matches the
language of the page.

The repository's community documents (contributing, security, support, code of
conduct) and the changelog are maintained in English. Issues and pull requests in
Chinese or English are welcome.
