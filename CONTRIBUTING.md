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

Requirements: Node 20 or newer (the current build was verified on Node 24.16.0)
and npm. There are no runtime dependencies besides the `vue` peer.

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run check:dist
npm pack
```

- `npm test` runs Vitest in a Node environment (currently 76 tests in 6 files).
- `npm run typecheck` runs `vue-tsc --noEmit`.
- `npm run build` runs the type check, the Vite library build, the declaration
  build and the `check-dist.mjs` check.
- `npm pack` triggers `prepack` (a rebuild) and writes
  `kestrel-vue3-1.0.0.tgz`.

Run the relevant checks before opening a pull request. CI runs the same steps
with `npm pack` on Node 20.x, 22.x and 24.x.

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
  telemetry limits, localization and pure helpers. The current suite also
  audits component templates for hardcoded copy, remote imports and stable
  hooks; keep it passing.
- **Examples.** [examples/vue-quickstart](examples/vue-quickstart) is a
  reference app. It is not built by the SDK test suite, so keep it in sync when
  a public prop, event or type changes.

## Documentation

Documentation is bilingual and mirrors by file:

- root: [README.md](README.md) and [README.zh-CN.md](README.zh-CN.md);
- guides: `docs/API.md`, `docs/INTEGRATION.md`, `docs/THEMING.md`,
  `docs/PROTOCOL.md`, `docs/FAQ.md`, `docs/ROADMAP.md` and their counterparts in
  `docs/zh-CN/`;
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
