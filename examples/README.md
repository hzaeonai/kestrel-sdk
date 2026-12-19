# Examples

**English** | [简体中文](README.zh-CN.md)

## vue-quickstart

A minimal Vite + Vue 3 single-page app that shows the complete client flow:
render `KestrelCaptcha`, wait for `verified`, send the ticket to your login
endpoint in the `X-Kestrel-Ticket` header, and reset the widget when the login
fails.

It demonstrates:

- importing `KestrelCaptcha` and `@kestrel/vue3/style.css`;
- typing the template ref as `KestrelCaptchaExpose` and reading a typed
  `VerifiedEvent`;
- keeping the ticket only until the protected request is made;
- clearing the ticket and calling `reset()` after **any** non-2xx login response
  (the backend consumes the ticket before checking the password) and after a
  network failure;
- a `zh-CN` / `en-US` language switcher that updates both the component's
  `locale` prop and `document.documentElement.lang`. The SDK reloads its
  challenge when the locale changes, so the app clears its own ticket as well;
- responsive styling and `prefers-reduced-motion` handling for the example page
  itself.

This is a reference app. The repository's SDK unit tests do not build or run
it, and no server or accounts are included. The example's `/api/login` request
is intentionally paired with your own backend.

### What you need

- Node 20 or newer.
- A built SDK at the repository root (the example depends on the root package
  via `"file:../.."`).
- A Kestrel server reachable under `/kestrel` and your own backend endpoint at
  `/api/login` that consumes the ticket. During development, `vite.config.ts`
  proxies both `/kestrel` and `/api` to `http://localhost:8080`. Change that
  target in [vite.config.ts](vue-quickstart/vite.config.ts) to match your
  deployment, or remove the proxy and adjust `api-base` if the browser should
  call a different origin.

The login endpoint is your application code, not part of the SDK. It must
consume the ticket with the Kestrel server's ticket-verification integration
**before** checking credentials and return a non-2xx status when the login fails.
See [docs/INTEGRATION.md](../docs/INTEGRATION.md) for the flow and pseudo-code.

### Run it

From the repository root:

```bash
npm ci
npm run build
```

Then:

```bash
cd examples/vue-quickstart
npm install
npm run dev
```

Open the URL Vite prints (the default is `http://localhost:5173`). The build
step at the root is required because the example installs the root package from
`file:../..`; the package's runtime files live in its generated `dist/`
directory.

Other scripts:

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server with the `/kestrel` and `/api` proxy. |
| `npm run typecheck` | Run `vue-tsc --noEmit` for the example. |
| `npm run build` | Type-check and produce a production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |

`node_modules`, `dist` and lockfiles created by an example install are not
committed. Install dependencies locally when you want to run it.

### Expected behaviour

- While the component loads, it shows a skeleton; without a reachable server it
  shows a localized error and a retry button.
- After a successful verification, the login button sends the ticket in
  `X-Kestrel-Ticket` alongside the JSON body `{ username, password }`.
- On a non-2xx login response or a network error, the app clears the ticket and
  calls `captcha.value?.reset()`, which discards the challenge and loads a new
  one before the next attempt.
- On success the example clears the password and resets the widget so it can be
  used again on the same page.
- Switching the language discards the old ticket and reloads the widget in the
  selected language; the page's own labels switch too.

### Files

```text
vue-quickstart/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.vue      login form, locale switcher and ticket handling
    ├── env.d.ts     Vite client types
    ├── main.ts      app entry and stylesheet imports
    └── style.css    styling for the example page
```

For the full API, see [docs/API.md](../docs/API.md); for theming, see
[docs/THEMING.md](../docs/THEMING.md). The Chinese guide is at
[README.zh-CN.md](README.zh-CN.md).
