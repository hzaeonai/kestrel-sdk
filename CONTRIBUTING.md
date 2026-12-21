# Contributing

Thanks for helping improve the Kestrel Vue 3 SDK. This repository is the
open-source browser client only; the Kestrel server is a separately licensed
product and its source is not here. Contributions to the SDK, its types, tests,
styles, examples and documentation are welcome.

## Before you start

- Read the [Code of Conduct](CODE_OF_CONDUCT.md). It applies to all project
  spaces.
- For a bug, open an issue using the bug report form. Include the SDK version,
  Vue version, browser/OS, a minimal reproduction and any redacted console or
  network details. **Never** include tickets, tokens, customer data or secrets in
  an issue, a screenshot, a log or a reproduction repository.
- For a non-trivial feature, open a feature request first so the API and
  compatibility impact can be discussed. Ideas without a commitment are listed
  in [docs/ROADMAP.md](docs/ROADMAP.md).
- For a vulnerability, do **not** open a public issue. Follow
  [SECURITY.md](SECURITY.md).

## Development setup

Requirements: Node 20 or newer and npm. There are no runtime dependencies besides the `vue` peer. The release build was verified on Node 24.16.0. On Node 26, set `NODE_OPTIONS=--no-webstorage` for Vitest so its component tests use jsdom Web Storage.

```bash
npm ci
npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome
npm pack
```

- `npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome` is the repository quality gate: the package
  scripts configured for tests (including component/jsdom tests), type
  checking, lint/format, coverage and the build/dist checks. `test:browser`
  starts a Vite harness, uses a locally installed Chrome/Chromium
  (`KESTREL_E2E_CHROME` or `CHROME_PATH` overrides discovery) and runs 11
  Playwright scenarios plus three axe-core WCAG 2 A/AA audits. Without a
  browser it prints a clear SKIP; pass `--require-chrome` (as CI does) to make
  that a failure. See `package.json` for the exact commands.
- `npm pack` runs `prepack` to rebuild the SDK and prints the tarball filename.
  The package name and version come from the checkout’s `package.json`.

Run the relevant checks before opening a pull request. CI runs the same steps
with `npm pack` on Node 20.x, 22.x and 24.x. The Vitest suite currently reports
175 passing tests across 15 files; the browser suite runs 11 scenarios / 375
assertions with three axe audits (0 violations on the recorded Windows Chrome
159 run; GitHub-hosted CI has not been observed here).

## Project conventions

- **Public API.** Preserve backward compatibility inside the 1.x line. Props,
  events, exposed methods, exported types/helpers and the documented DOM
  selectors are public API. Breaking changes need a major release and a clear
  migration note.
- **Protocol.** Keep `apiVersion: "1.0"` compatibility. Unknown challenge types
  or interactions must be rejected with `KESTREL_BAD_RESPONSE` instead of being
  guessed. Response validation belongs in `src/protocol.ts` and needs tests.
- **No runtime dependencies.** `vue` stays the only peer dependency. Do not add
  runtime packages, remote fonts, analytics, CDN assets or third-party network
  calls.
- **Privacy.** Do not read form values, page text, storage contents or
  third-party state. Do not log tickets, answers or raw telemetry. Changes to
  what `track.v1` collects must be documented and reflected in both languages.
  Keep `telemetryLevel: 'off'` free of `navigator`/`screen`/`window`/`Intl`
  reads and behavioural sampling; `privacyMode: 'off'` belongs only on `off`
  verify telemetry and never on challenge requests or `full`/`minimal`.
- **Localization.** Every visible string, `aria-label` and `title` must come from
  the i18n dictionaries. Keep `zh-CN` and `en-US` keys and `{placeholders}` in
  sync. Avoid mixed-language copy in either dictionary. Known error codes are
  localized by code; raw server diagnostics are not rendered.
- **Accessibility.** Keep keyboard operation, visible focus, ARIA values/labels,
  live regions and `prefers-reduced-motion` behaviour intact. Note template
  changes that affect the stable selectors in `docs/THEMING.md` and the DOM
  contract in `docs/API.md`.
- **Styles.** New colours, radii, shadows and fonts should come from `--kst-*`
  tokens. Keep legacy token names working. `style.css` must remain
  self-contained and scoped under `.kestrel-captcha`.
- **Tests.** Add or update tests for protocol validation, request building,
  telemetry limits, localization, pure helpers and component/jsdom behaviour.
  The suite also audits component templates for hardcoded copy, remote imports,
  image bindings and stable hooks; keep it passing.
- **Examples.** [examples/vue-quickstart](examples/vue-quickstart) is a
  reference app. It is not built by the SDK test suite, so keep it in sync when
  a public prop, event or type changes.

## Documentation

Documentation is bilingual and mirrors by file:

- root: [README.md](README.md) and [README.zh-CN.md](README.zh-CN.md);
- guides: `docs/API.md`, `docs/INTEGRATION.md`, `docs/THEMING.md`,
  `docs/LOGIN_PATTERNS.md`, `docs/PROTOCOL.md`, `docs/FAQ.md`,
  `docs/ROADMAP.md` and their counterparts in `docs/zh-CN/`;
- example guide: [examples/README.md](examples/README.md) and
  [examples/README.zh-CN.md](examples/README.zh-CN.md).

Update both languages in the same pull request. Keep code blocks, tables and
commands accurate: read the source for prop names, defaults and error codes
rather than trusting old prose. Relative links should resolve inside the
repository. Screenshots use `docs/screenshots/en/` for English pages and
`docs/screenshots/zh-CN/` for Chinese pages, and should have matching
dimensions.

## Pull requests

1. Fork the repository and create a topic branch.
2. Keep the change focused. Separate refactors from behavioural changes.
3. Add tests and both-language documentation when the public surface changes.
4. Run the checks listed above and fill in the pull request template.
5. Make sure you have the right to contribute the code under Apache-2.0 and
   that no third-party code with incompatible terms is included.

Review looks for: correctness, backward compatibility, privacy and locale
behaviour, accessibility, self-contained styles, test coverage, and truthful
documentation. Maintainers may ask for changes or decline a change that does
not fit the project's scope.

By contributing, you agree that your contribution is licensed under the
[Apache License 2.0](LICENSE). "Kestrel", "Kestrel 锐识" and the Aperture K mark
are trademarks of the Kestrel project; see [NOTICE](NOTICE).
