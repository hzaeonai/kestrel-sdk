# Frequently asked questions

**English** | [简体中文](zh-CN/FAQ.md)

Troubleshooting and integration questions for `@kestrel/vue3` v1.0.0. The SDK is
the browser component only; the Kestrel server is a separately licensed product.
See [INTEGRATION.md](INTEGRATION.md) for worked setup and [PROTOCOL.md](PROTOCOL.md)
for the wire contract.

## Installation and loading

### The widget renders but has no styles

Import the stylesheet once in your application entry:

```ts
import '@kestrel/vue3/style.css';
```

The CSS is exported separately from the component and is not injected at
runtime. If you use a CSS framework or a reset that runs late, check that your
bundler emits the package stylesheet and that your reset does not override the
component's styles. All rules are scoped under `.kestrel-captcha`.

### `npm install @kestrel/vue3` cannot find the package

There is no public npm registry release yet. Install the release tarball
(`npm install ./kestrel-vue3-1.0.0.tgz`) or build one from source
(`npm ci && npm run build && npm pack`). The package name is `@kestrel/vue3`.

For [examples/vue-quickstart](../examples/vue-quickstart), the
`"@kestrel/vue3": "file:../.."` dependency points at the repository root. Build
the SDK first (`npm run build` at the root), then install the example's own
dependencies. The example is a reference app and does not include a server.

### The challenge never loads or shows an error

Check the network panel and the component state:

```ts
const state = captcha.value?.getState();
console.log(state?.status, state?.error);
// or read the DOM: document.querySelector('.kestrel-captcha')?.getAttribute('data-state')
```

Common causes:

- **Wrong `apiBase`.** The default is `''`, which posts to same-origin
  `/v1/challenge` and `/v1/verify`. If your Kestrel server is mounted at
  `/kestrel`, pass `api-base="/kestrel"` or a full URL. A 404 usually means the
  path is wrong. An HTML page returned with status 200 by a dev server becomes
  `KESTREL_BAD_RESPONSE` (the SDK expects JSON).
- **Server not reachable or not started.** The event is `error` with
  `KESTREL_NETWORK_ERROR`, or `KESTREL_TIMEOUT` after 15 seconds.
- **CORS or mixed content.** See [CORS and network](#cors-and-network).
- **Server-side setup.** `KESTREL_INTERNAL` or `KESTREL_LICENSE_INVALID` comes
  from the Kestrel server, not from the browser. Check the server status and
  license with your operator; the server is not part of this repository.

### Does the SDK work with Vue 2, React or another framework?

No. The component is built for Vue 3 (`vue: "^3.2.0"`) and ships no React,
Vue 2, Svelte or Angular wrapper. The `/v1` HTTP protocol is framework-agnostic;
you can implement another client against [PROTOCOL.md](PROTOCOL.md), but this
project does not provide one. Vue 2.7 is not supported.

### Do I need my own backend?

Yes, for the protected action. The browser component obtains a one-time ticket
from the Kestrel server. Your backend must consume that ticket with the Kestrel
server's ticket-verification integration before checking credentials or
performing the sensitive action. This repository contains no server code and no
hosted service. The Kestrel server is separately licensed.

### Is an offline solver or test-answer endpoint included?

No. The SDK renders challenges, collects the user's interaction and submits it.
It never knows target coordinates or answers, and it does not contain an answer
solver. Answers must come from the user. Automated test oracles, if any, belong
to the server's test tooling, not to this package.

## CORS and network

### The browser reports a CORS error

The SDK calls `fetch` against `apiBase`. If the page origin differs from the API
origin, the Kestrel server must allow your origin with the appropriate CORS
response headers (including the `OPTIONS` preflight for JSON posts and any
custom headers). The SDK sends `Content-Type: application/json`,
`Accept: application/json`, and optionally the headers from the `headers` prop.

If your deployment does not already allow the origin, either configure CORS on
the server/reverse proxy or — usually simpler — expose the Kestrel API on the
same origin as the page through a reverse proxy. A Vite development proxy looks
like this:

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/kestrel': 'http://localhost:8080',
      '/api': 'http://localhost:8080',
    },
  },
});
```

Adjust the target to your deployment. A proxy must preserve the API paths
`/v1/challenge` and `/v1/verify` under the prefix you pass as `apiBase`.

### The page is HTTPS but the API is HTTP

Browsers block mixed active content: an HTTPS page cannot call an HTTP API. Serve
the Kestrel API over HTTPS on the same origin (reverse proxy) or at an HTTPS URL
allowed by CORS. Do not mix an HTTPS login page with a plain HTTP captcha
endpoint.

### My session cookie is not sent cross-origin

The SDK uses `credentials: 'same-origin'`, not `'include'`. Same-origin requests
carry cookies; cross-origin requests do not. Use a same-origin reverse proxy, or
supply an explicit `Authorization` header through the `headers` prop when your
architecture requires bearer tokens. Do not place long-lived secrets in a
browser bundle. See [PROTOCOL.md](PROTOCOL.md#endpoints-and-transport).

### Requests time out

The component aborts a request after 15 seconds and reports `KESTREL_TIMEOUT`
(an `error` event, with a retry button). There is no timeout prop. Check proxy
timeouts and server latency. The exported helpers (`postJson` and the request
functions) accept a `timeoutMs` option if you build a custom flow; the component
itself uses 15000.

## Errors and refreshing

### I see 403 `KESTREL_RISK_BLOCKED`. How do I get past it?

You do not bypass it. The card enters `blocked`, shows a localized message and a
manual retry button; the SDK does not automatically loop. Risk decisions are
made by the server. Respect the block, let the user retry later or ask your
operator to review the deployment. Remove nothing from the protected flow to
"work around" a block.

### I see 403 `KESTREL_LICENSE_INVALID`

This is a server licensing problem: the Kestrel server's license is missing,
expired, invalid for the current host/domain, or lacks a required feature. The
message shown in the card is intentionally localized and generic; the operator
needs to check the server logs and license configuration. It is not caused by
the Vue component, and retrying from the browser will not fix it.

### I see 429 `KESTREL_RATE_LIMITED`

The server rate limit was reached. The SDK shows the `blocked` state with a
retry button and does not auto-refresh. Honor the server's `Retry-After`
response header and avoid building your own tight retry loop around the widget.
If this happens often, review your traffic and the server's rate-limit
configuration with your operator.

### Why did the card change challenges by itself?

For two outcomes the SDK replaces the challenge automatically after a random
900–1400 ms: `KESTREL_MISMATCH` (wrong answer) and `KESTREL_EXPIRED` (server or
local countdown expiry). The old challenge is locked while the replacement
loads. Risk blocks, rate limits, license errors, network failures and other
server rejections do **not** auto-loop; they show an explicit retry button.

### The server's error message is not shown in the card

By design. Error copy is selected by error `code` from the SDK's two localized
dictionaries. Unknown server diagnostics are never rendered, so a Chinese card
cannot be filled with an English server message. Inspect `event.code` (and the
Network response's `code` and `requestId`) when debugging. Use your own
localized UI text for errors outside the widget.

### How do I know which error occurred?

Listen for `failed` and `error`; both payloads contain `{ code, message }`.
`failed` means a structured rejection (mismatch, expiry, blocked, license,
bad request, internal, or local expiry); `error` means a transport-level problem
(network, timeout, malformed response). `getState().error?.code` gives the same
code after the fact. The event payloads do not include the server `requestId`;
use your browser's network panel or server logs for that.

### The ticket is rejected by my backend

Common reasons:

- The ticket was already consumed. It is single-use, including on a failed
  password check. Obtain a new challenge and ticket.
- It expired before your backend consumed it. Send it promptly; check
  `expiresIn` and clock differences.
- The backend checked it against a different scene (`action`) than the
  `scene` prop used when the challenge was requested.
- The header is missing, misspelled, or the value is empty. The Kestrel Spring
  Boot starter reads `X-Kestrel-Ticket` by default; if your endpoint uses a
  different header, forward the value consistently.
- The ticket belongs to a different user/session flow. It is not a session
  token and has no client-readable claims.

Missing tickets produce `403 KESTREL_REQUIRED`; invalid, expired, used or
wrong-action tickets produce `403 KESTREL_INVALID_TICKET` in the Kestrel starter
integration. See [PROTOCOL.md](PROTOCOL.md#3-ticket-consumption-on-your-backend).

### Login failed (wrong password) and the next attempt fails immediately

Your backend consumes the ticket before checking the password, so the ticket is
already spent. On any non-2xx login response, clear your stored ticket and call
`captcha.value?.reset()`. The next submit must wait for a fresh `verified` event.
This is also true when the login request fails at the network layer; resetting
is safe even if the old ticket was not consumed.

## Locale and theming

### How do I switch the widget language?

Bind the `locale` prop (`:locale="locale"`) with `'zh-CN'` or `'en-US'`. Changing
it discards the current ticket and loads a new challenge in the new language;
the normalized locale is also sent to the server so the prompt matches. The SDK
does not change `document.documentElement.lang` — set that in your app. See the
[example app](../examples/vue-quickstart/src/App.vue).

### Why is my `zh-TW` or unknown locale showing Simplified Chinese?

The SDK ships exactly two dictionaries. `en`, `en-*` (case-insensitive, `_`
accepted) maps to `en-US`; Chinese tags (including `zh-TW`), empty values and
unknown tags map to `zh-CN`, which is the Simplified Chinese copy. This
normalization also applies to the request locale sent to the server. English is
not selected by any tag other than `en*`.

### My custom `title` does not change with the language

`title` is an explicit override and is not run through the SDK dictionary. When
you use a language switcher, compute the title yourself from your own localized
strings or omit `title` to use the built-in localized title. The Aperture K and
lowercase brand wordmark in the header are separate from this title and do not
change when `title` is set.

### How do I follow the system dark mode?

The SDK has `appearance="light" | "dark"` but does not read
`prefers-color-scheme` itself. Create a reactive value from
`window.matchMedia('(prefers-color-scheme: dark)')` in `onMounted`, listen for
`change`, and bind `:appearance`. An example is in
[THEMING.md](THEMING.md#dark-appearance). If you override brand tokens, provide
dark values as well.

### How do I change the widget width?

There is no size prop. Set a wrapper width, or override the public inline root
(maximum 420px by default):

```css
.captcha-zone .kestrel-captcha--inline {
  max-width: 460px;
}
```

The card and canvas scale with it. Avoid reducing the slider handle or keypad
keys below their accessible target sizes.

### `theme="ridge-dawn"` does not change my page's colors

The `theme` prop is a **server-side image theme id**; it changes the challenge
artwork generated by the server, not the SDK's CSS. For widget colors use the
`--kst-*` tokens in [THEMING.md](THEMING.md). Omit `theme` to let the server pick
its default. The 16 built-in themes are family-specific: ten photo themes for
`SLIDER`/`ROTATE` (default `ridge-dawn`) and six studio themes for
pick/pair/count (default `paper-studio`). A missing, unknown or cross-family id
falls back to the family default; the response's `theme` field always tells you
which theme was actually used.

### Can I use Tailwind or my own CSS framework with it?

Yes. The SDK ships plain scoped CSS. Import `@kestrel/vue3/style.css` and add
your own wrapper classes or token overrides; no Tailwind configuration is
required or shipped. Do not use broad resets that override inputs/buttons inside
`.kestrel-captcha` after loading the SDK stylesheet unless you have checked the
resulting focus and contrast states.

## Privacy and telemetry

### What telemetry does the SDK send?

The challenge request carries `client.signals`; the verify request carries a
`track.v1` object. In `full` mode those environment signals can include
`webdriver`, `languages`, `language`, `platform`, `timezone`,
`hardwareConcurrency`, `deviceMemory`, `touchPoints`, `screen`, `viewport`,
`devicePixelRatio` and `cookieEnabled`, when the browser exposes them. In
`full` mode only, `automationHints` may list fixed helper categories
(`playwright`, `webdriver-globals`, `chromedriver-globals`,
`phantom-nightmare`) from a bounded presence check of browser global names; no
raw values are read. These hints are optional and forgeable, not proof of a
bot. The
behavioural fields are `durationMs`, up to 256 relative pointer samples and the
latest 32 click samples, plus the normalized attempt `locale`. All of it is sent
only to `apiBase`. The SDK does not read form values, page text, storage
contents or cookies, and it makes no third-party or analytics requests.
`telemetryLevel="minimal"` limits the signals to `webdriver`, `language` and
`timezone`. The complete field list and limits are in
[PROTOCOL.md](PROTOCOL.md#telemetry-trackv1) and the
[README](../README.md#telemetry-and-privacy).

### Can I disable telemetry?

There is no prop that turns telemetry off. `telemetryLevel="minimal"` reduces
the environment signals, but pointer and click behaviour samples are still
collected and submitted with the answer. Signals and telemetry are
attacker-controlled risk features, not authentication. If your policy cannot
allow behavioural samples, review the source before adopting the SDK; it is
Apache-2.0, so you can fork or modify it, but the Kestrel server's policy (not
the SDK) ultimately decides what it requires. The SDK itself adds no analytics
and makes no calls other than the two `/v1` requests.

## Types, SSR and support

### Nuxt or SSR reports `window is not defined` or hydration warnings

The widget is browser-only in practice: it uses `Teleport`, pointer geometry,
focus management and per-instance random IDs. In Nuxt, wrap it in `<ClientOnly>`
or register it from a `.client.ts` plugin. In other SSR frameworks, render it
only after mount (`v-if="mounted"` set in `onMounted`). See
[INTEGRATION.md](INTEGRATION.md#nuxt-and-ssr). Do not render it unconditionally
inside a server-rendered tree.

### `preferredType` / `preferredRecipe` is ignored

Those props are lab/test hints. The server considers them only when its policy
allows preference for that exact scene (for example the `demo` scene of a lab),
the requested recipe/type is eligible (enabled, scene-matched, not disabled by
server policy and allowed by risk), and never at the expense of server-side
policy. They are not a way to force a challenge type in production. Omit them
from production login/action flows; the SDK does not guess or enforce a valid
recipe.

### How do I get the ticket?

Listen for `verified` and read `event.ticket`, or call `captcha.value?.getTicket()`
after the status has reached `success`. `verified` fires for both a normal
`PASS` and an `ALLOW` silent pass. A ticket exists only after success; loading,
resetting or remounting clears it. Keep it in memory just long enough to call
your backend, and never log it.

### What is the test and browser support status?

The repository has 76 unit tests in 6 files (Vitest, Node environment): protocol
and client, request building, telemetry, utilities, i18n and template audits. It
does not contain browser end-to-end tests or an automated accessibility audit.
The CI workflow runs on Node 20.x, 22.x and 24.x; the current build was verified
locally on Node 24.16.0. The browser target is modern evergreen browsers with
Pointer Events, AbortController and fetch — see
[README.md](../README.md#browser-support-and-ssr).

### I found a security issue. Where do I report it?

Privately, following [SECURITY.md](../SECURITY.md). Do not open a public issue
with exploit details or production tickets. Browser-side leaks of tickets,
answers or target data are in scope; the server's risk policy and ticket
enforcement are outside this SDK repository, though reports that affect the
integration are welcome through the same private channel.
