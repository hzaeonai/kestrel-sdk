# SDK quickstarts

Use Node.js 24. Choose the SDK source that matches your deployment.

- **Public SDK source checkout.** From the root of the public SDK repository, install and build the local SDKs before running `npm install` in the example directory.

```sh
npm ci --prefix frontend/sdk
npm run build --prefix frontend/sdk
npm ci --prefix frontend/adapters
npm run build --prefix frontend/adapters
```

- **Released npm package.** In a copy of a quickstart, use `npm install @hzaeonai/kestrel-web` for Web and Next.js or `npm install @hzaeonai/kestrel-vue3` for Vue. This replaces the source dependency with a registry package. Choose a published version compatible with your server.
- **Delivery kit.** Run `npm install` in the example directory. Its dependency points to the SDK TGZ shipped under `sdk/` in that same kit.

| Directory | Client | Backend |
| --- | --- | --- |
| `vue-quickstart` | Native Vue 3 SDK and a login form | Kestrel reference app with `POST /api/auth/login` |
| `web-quickstart` | HTML/Web Component, React, Angular and Svelte, selected by links on the page | Delivery kit's independent Spring consumer |
| `next-quickstart` | Server-rendered shell and client React adapter | Delivery kit's independent Spring consumer |

Run `npm run dev` in the selected directory and open the printed URL. The proxies default to `http://127.0.0.1:8080`. Set `KESTREL_EXAMPLE_ORIGIN` to the corresponding backend origin before starting the development server. For a production Next.js build, set it before `npm run build`.

The independent Spring consumer serves the Kestrel APIs and `POST /api/confirmation` on the same origin. Web and Next.js request scene `confirmation`. Complete the human verification to send the SDK's `verified` ticket once in the `X-Kestrel-Ticket` header. The page shows **Action confirmed** after the handler returns `confirmed`. After a failed submission, **Try again** requests a fresh verification. Switching the challenge language reloads it, and switching Web frameworks unmounts the previous adapter. The Angular example compiles its small host in the browser. Use your normal Angular build in your application.
