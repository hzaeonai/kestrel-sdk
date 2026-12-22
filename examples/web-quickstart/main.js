import '@hzaeonai/kestrel-web/style.css';
import '../shared/quickstart.css';
import { confirmationOptions, createConfirmation, loadingConfirmation } from '../shared/confirmation.js';

const target = document.getElementById('challenge');
const status = document.getElementById('status');
const locale = document.getElementById('locale');
const retry = document.getElementById('retry');
const links = document.querySelectorAll('nav a[data-framework]');
const options = () => ({ ...confirmationOptions, locale: locale.value });

const mount = {
  html: async (host, flow) => {
    const { defineKestrelElement } = await import('@hzaeonai/kestrel-web');
    defineKestrelElement();
    const element = document.createElement('kestrel-captcha');
    element.options = options();
    const listeners = new AbortController();
    element.addEventListener('kestrel-loaded', flow.loaded, { signal: listeners.signal });
    element.addEventListener('kestrel-verified', ({ detail }) => flow.verified(detail), { signal: listeners.signal });
    element.addEventListener('kestrel-error', ({ detail }) => flow.error(detail), { signal: listeners.signal });
    host.append(element);
    return {
      update: () => { element.options = options(); },
      reset: () => element.reset(),
      dispose: () => { listeners.abort(); element.remove(); },
    };
  },
  react: async (host, flow) => {
    const [{ createElement, createRef }, { createRoot }, { KestrelCaptcha }] = await Promise.all([
      import('react'), import('react-dom/client'), import('@hzaeonai/kestrel-web/react'),
    ]);
    const root = createRoot(host);
    const captcha = createRef();
    const update = () => root.render(createElement(KestrelCaptcha, {
      ...options(), ref: captcha, onLoaded: flow.loaded, onVerified: flow.verified, onError: flow.error,
    }));
    update();
    return { update, reset: () => captcha.current?.reset(), dispose: () => root.unmount() };
  },
  angular: async (host, flow) => {
    await import('@angular/compiler');
    const [{ Component, signal }, { createApplication }, { KestrelCaptchaComponent }] = await Promise.all([
      import('@angular/core'), import('@angular/platform-browser'), import('@hzaeonai/kestrel-web/angular'),
    ]);
    const settings = signal(options());
    class Example {
      options = settings;
      loaded = flow.loaded;
      verified = flow.verified;
      error = flow.error;
    }
    Component({
      selector: 'kestrel-example',
      imports: [KestrelCaptchaComponent],
      template: `<kestrel-verification [options]="options()" (loaded)="loaded($event)"
                  (verified)="verified($event)" (error)="error($event)" />`,
    })(Example);
    const app = await createApplication();
    if (!host.isConnected) {
      app.destroy();
      return;
    }
    try {
      settings.set(options());
      app.bootstrap(Example, host);
    } catch (failure) {
      app.destroy();
      throw failure;
    }
    return {
      update: () => settings.set(options()),
      reset: () => host.querySelector('kestrel-captcha')?.reset(),
      dispose: () => app.destroy(),
    };
  },
  svelte: async (host, flow) => {
    const [{ mount, unmount }, { writable }, { default: SvelteExample }] = await Promise.all([
      import('svelte'), import('svelte/store'), import('./SvelteExample.svelte'),
    ]);
    const settings = writable(options());
    const example = mount(SvelteExample, { target: host, props: { options: settings, flow } });
    return {
      update: () => settings.set(options()),
      reset: () => example.reset(),
      dispose: () => unmount(example),
    };
  },
};

let active;

function render({ message, busy, retry: retryLabel }) {
  status.textContent = message;
  locale.disabled = busy;
  retry.hidden = !retryLabel;
  retry.textContent = retryLabel;
}

function close() {
  const current = active;
  active = undefined;
  current?.flow.dispose();
  current?.widget?.dispose();
  target.replaceChildren();
}

async function open(framework) {
  close();
  render(loadingConfirmation);
  for (const link of links) {
    if (link.dataset.framework === framework) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  const current = { flow: createConfirmation((next) => { if (current === active) render(next); }) };
  active = current;
  const host = document.createElement('div');
  target.append(host);
  try {
    const widget = await mount[framework](host, current.flow);
    if (current === active) current.widget = widget;
    else widget?.dispose();
  } catch {
    current.flow.error({ message: 'Could not load this framework example.' });
  }
}

function openCurrent() {
  const framework = new URLSearchParams(location.search).get('framework');
  return open(Object.hasOwn(mount, framework) ? framework : 'html');
}

for (const link of links) {
  link.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey
        || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.href !== location.href) history.pushState(null, '', link.href);
    openCurrent();
  });
}
locale.addEventListener('change', () => {
  if (!active?.widget) return;
  active.flow.restart();
  active.widget.update();
});
retry.addEventListener('click', () => {
  if (!active?.widget) {
    openCurrent();
    return;
  }
  active.flow.restart();
  active.widget.reset();
});
window.addEventListener('popstate', openCurrent);
window.addEventListener('pagehide', close);
window.addEventListener('pageshow', ({ persisted }) => { if (persisted) openCurrent(); });
openCurrent();
