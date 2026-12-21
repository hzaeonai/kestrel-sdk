# Support

This repository covers the **open-source `@hzaeonai/kestrel-vue3` browser SDK**. It does
not contain the Kestrel server. Server installation, configuration, licensing,
risk policy and ticket-verification behavior are supported separately by the
Kestrel server vendor through your commercial channel.

## Start with the documentation

- [README.md](README.md) — overview, installation, quick start and API summary.
- [docs/FAQ.md](docs/FAQ.md) — CORS, mixed content, loading failures, 403/429,
  auto-refresh, locale, SSR, telemetry and ticket reuse.
- [docs/INTEGRATION.md](docs/INTEGRATION.md) — Vue 3 and backend integration,
  modal mode, Nuxt/SSR.
- [docs/API.md](docs/API.md) — props, events, exposed methods and types.
- [docs/PROTOCOL.md](docs/PROTOCOL.md) — wire protocol and error codes.
- [docs/THEMING.md](docs/THEMING.md) — tokens, dark appearance and CSS hooks.
- [examples/README.md](examples/README.md) — running the quickstart example.
- [docs/zh-CN/README.md](docs/zh-CN/README.md) — Chinese documentation index.

## Bugs and feature requests

- **Bug:** use the bug report issue form. Include the SDK version, Vue version,
  browser and OS, the Kestrel server version if relevant, clear reproduction
  steps and the smallest possible code sample. Redact tickets, tokens, personal
  data and secrets from logs and screenshots.
- **Feature:** use the feature request form. Describe the use case, the API you
  would expect and any compatibility or server-protocol impact. See the
  non-binding [roadmap](docs/ROADMAP.md) first.
- **Security:** follow [SECURITY.md](SECURITY.md). Never report vulnerabilities
  in a public issue.

This is an open-source project maintained on a best-effort basis; there is no
guaranteed response time or support SLA for the SDK.

## What this repository cannot help with

- Obtaining, installing or configuring the Kestrel server or its license.
- Debugging server-side risk decisions, rate limits, challenge generation or
  business-endpoint ticket enforcement.
- Recovering tickets or credentials, or bypassing a blocked verification.
- Support for frameworks other than Vue 3 — the SDK is Vue 3 only.

For those topics, contact the Kestrel server vendor through your commercial
support channel. If you are unsure whether an issue is in the SDK or the server,
open an SDK issue with the request/response shape (redacted) and the SDK error
code; we can help identify which side it belongs to.

## Commercial support

Commercial support, licensing questions and server updates are handled through
the Kestrel project's commercial channel supplied with your license. Commercial
terms are handled through that channel.
