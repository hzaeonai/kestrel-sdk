# Kestrel Web SDK

Use the same Kestrel challenge UI with HTML, React 19, Next.js, Angular 21, or Svelte 5. The component uses the Kestrel server's existing `/kestrel/v1` protocol. Pass the returned ticket to your protected server endpoint.

Check `npm view @hzaeonai/kestrel-web@2.0.1 version --registry=https://registry.npmjs.org`. If that version is listed, run `npm install @hzaeonai/kestrel-web@2.0.1`. For offline installs or candidate testing, use the matching `hzaeonai-kestrel-web-2.0.1.tgz` from your delivery kit. Load `@hzaeonai/kestrel-web/style.css` once in the app's global stylesheet entry. Set `apiBase` to your server's challenge API base and use the same `scene` as your protected route.

### HTML and other frameworks

```js
import { defineKestrelElement } from '@hzaeonai/kestrel-web';
import '@hzaeonai/kestrel-web/style.css';

defineKestrelElement();
const element = document.querySelector('kestrel-captcha');
element.options = { apiBase: '/kestrel', scene: 'login', showBranding: false };
element.addEventListener('kestrel-verified', ({ detail }) => useTicket(detail.ticket));
```

Place `<kestrel-captcha></kestrel-captcha>` in the page. The element also emits `kestrel-loaded`, `kestrel-failed`, `kestrel-error`, and `kestrel-closed`. Use the `options` property for structured values and booleans. Replace it with a new object when updating configuration.

### Framework exports

| Framework | Import |
| --- | --- |
| React 19 or Next.js | `KestrelCaptcha` from `@hzaeonai/kestrel-web/react` |
| Angular 21 | `KestrelCaptchaComponent` from `@hzaeonai/kestrel-web/angular` |
| Svelte 5 | Default component from `@hzaeonai/kestrel-web/svelte` |

Load global CSS in the app entry, root layout or Angular styles configuration. In Next.js, handle ticket callbacks inside a Client Component. In Angular, add `KestrelCaptchaComponent` to the host component's imports. The Vue 3 package exposes a `brand` slot for replacing the logo with Vue content.

#### React 19 and Next.js

```tsx
'use client';

import { KestrelCaptcha } from '@hzaeonai/kestrel-web/react';

export function LoginCheck() {
  return <KestrelCaptcha apiBase="/kestrel" scene="login" onVerified={({ ticket }) => useTicket(ticket)} />;
}
```

#### Angular 21

```ts
import { Component } from '@angular/core';
import { KestrelCaptchaComponent } from '@hzaeonai/kestrel-web/angular';

@Component({
  selector: 'login-check',
  imports: [KestrelCaptchaComponent],
  template: '<kestrel-verification [options]="options" (verified)="onVerified($event.ticket)" />',
})
export class LoginCheck {
  readonly options = { apiBase: '/kestrel', scene: 'login' };
  readonly onVerified = useTicket;
}
```

#### Svelte 5

```svelte
<script lang="ts">
  import Captcha from '@hzaeonai/kestrel-web/svelte';
</script>

<Captcha options={{ apiBase: '/kestrel', scene: 'login' }} onverified={({ ticket }) => useTicket(ticket)} />
```

Here `useTicket(ticket)` stands for the host application's login request or other protected operation.
