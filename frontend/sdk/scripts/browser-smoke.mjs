#!/usr/bin/env node
/**
 * Real-browser smoke tests and axe-core accessibility audits for @hzaeonai/kestrel-vue3.
 *
 * The script starts a programmatic Vite dev server for `tests/browser` (a real
 * Vue 3 page mounting `src/index.ts`), launches the locally installed Chrome
 * through `playwright-core` (no downloaded browser), mocks every
 * `/kestrel/v1/*` call inside Playwright, and fails on any external request.
 * axe-core is injected into the page and run with the WCAG 2.0 A/AA rule tags.
 *
 * Browser lookup order: KESTREL_E2E_CHROME, CHROME_PATH, platform-specific
 * Chrome/Chromium locations, then PATH. When no browser is found the script
 * prints a clear SKIP message and exits 0 unless `--require-chrome` (or
 * KESTREL_E2E_REQUIRE_BROWSER=1) is set.
 */
import { accessSync, constants } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import vue from '@vitejs/plugin-vue';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const SDK_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version: SDK_VERSION } = require(join(SDK_ROOT, 'package.json'));
const HARNESS_ROOT = join(SDK_ROOT, 'tests', 'browser');
const AXE_PATH = require.resolve('axe-core/axe.min.js');

const CHALLENGE_ID = 'ch_browser_number';
const PROMPT_TEXT = 'How many shapes are shown? Choose the correct number.';
const TICKET = 'tk_browser_pass';
/** Smallest valid 1x1 PNG, mirroring `tests/helpers/fixtures.ts`. */
const PIXEL_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
/** A scriptable SVG data URL: must be rejected before it can become an <img src>. */
const SVG_DATA_URL =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxzY3JpcHQ+YWxlcnQoMSk8L3NjcmlwdD48L3N2Zz4=';
const REQUIRE_CHROME =
  process.argv.includes('--require-chrome') || process.env.KESTREL_E2E_REQUIRE_BROWSER === '1';

const results = [];
const axeAudits = [];
let assertionCount = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function describe(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function ok(condition, message) {
  assertionCount += 1;
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message) {
  assertionCount += 1;
  if (!Object.is(actual, expected)) {
    throw new Error(`${message} (expected ${describe(expected)}, got ${describe(actual)})`);
  }
}

function deepEqual(actual, expected, message) {
  assertionCount += 1;
  if (!isDeepStrictEqual(actual, expected)) {
    throw new Error(`${message} (expected ${describe(expected)}, got ${describe(actual)})`);
  }
}

// ---------------------------------------------------------------------------
// Chrome discovery (self-contained; no dependency on repository-root scripts)
// ---------------------------------------------------------------------------

function isExecutable(file) {
  try {
    accessSync(file, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findOnPath(names) {
  const dirs = (process.env.PATH ?? process.env.Path ?? '').split(delimiter).filter(Boolean);
  for (const name of names) {
    if (name.includes('/') || name.includes('\\')) {
      if (isExecutable(name)) return name;
      continue;
    }
    for (const dir of dirs) {
      if (process.platform === 'win32') {
        const extensions = (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM')
          .split(';')
          .filter(Boolean);
        for (const extension of ['', ...extensions]) {
          const candidate = join(
            dir,
            name.toLowerCase().endsWith(extension.toLowerCase()) ? name : `${name}${extension}`,
          );
          if (isExecutable(candidate)) return candidate;
        }
      } else {
        const candidate = join(dir, name);
        if (isExecutable(candidate)) return candidate;
      }
    }
  }
  return null;
}

function cleanEnvironmentPath(value) {
  return (value ?? '').trim().replace(/^["']|["']$/g, '');
}

function discoverChrome() {
  const explicit =
    cleanEnvironmentPath(process.env.KESTREL_E2E_CHROME) ||
    cleanEnvironmentPath(process.env.CHROME_PATH);
  if (explicit) {
    if (!isExecutable(explicit)) {
      throw new Error(`KESTREL_E2E_CHROME/CHROME_PATH is not an executable browser: ${explicit}`);
    }
    return explicit;
  }

  const candidates = [];
  if (process.platform === 'win32') {
    for (const base of [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA,
    ]) {
      if (!base) continue;
      candidates.push(join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      candidates.push(join(base, 'Google', 'Chrome Beta', 'Application', 'chrome.exe'));
      candidates.push(join(base, 'Chromium', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push(join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'));
    candidates.push('/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/opt/google/chrome/chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    );
  }
  for (const candidate of candidates) {
    if (isExecutable(candidate)) return candidate;
  }
  return findOnPath(
    process.platform === 'win32'
      ? ['chrome', 'chrome.exe', 'chromium', 'chromium.exe']
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
  );
}

// ---------------------------------------------------------------------------
// Protocol fixtures (all network calls are fulfilled by page.route)
// ---------------------------------------------------------------------------

function numberChallenge(background = PIXEL_PNG) {
  return {
    apiVersion: '1.0',
    decision: 'CHALLENGE',
    challengeId: CHALLENGE_ID,
    type: 'SHAPE_COUNT',
    interaction: 'number',
    prompt: { key: 'prompt.number', text: PROMPT_TEXT },
    canvas: { width: 480, height: 300 },
    images: { background },
    params: { maxValue: 8 },
    expiresIn: 60,
  };
}

function passResponse() {
  return { apiVersion: '1.0', result: 'PASS', ticket: TICKET, expiresIn: 120 };
}

// ---------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------

async function readEvents(page) {
  return page.evaluate(() => window.__KESTREL_TEST__.events.map((event) => ({ ...event })));
}

async function readState(page) {
  return page.evaluate(() => window.__KESTREL_TEST__.getState());
}

async function readTicket(page) {
  return page.evaluate(() => window.__KESTREL_TEST__.getTicket());
}

async function waitForState(page, state) {
  await page.locator(`.kestrel-captcha[data-state="${state}"]`).waitFor({
    state: 'visible',
    timeout: 10000,
  });
}

async function waitReady(page) {
  await waitForState(page, 'ready');
  const firstKey = page.locator('.k-number-key').first();
  await firstKey.waitFor({ state: 'visible' });
  await firstKey.scrollIntoViewIfNeeded();
}

function eventsOf(events, type) {
  return events.filter((event) => event.type === type);
}

function checkSamples(list, label) {
  ok(Array.isArray(list), `${label} must be an array`);
  ok(list.length > 0, `${label} must contain at least one sample`);
  for (const [index, sample] of list.entries()) {
    ok(
      typeof sample.x === 'number' && Number.isFinite(sample.x) && sample.x >= 0 && sample.x <= 1,
      `${label}[${index}].x must be within 0..1, got ${sample.x}`,
    );
    ok(
      typeof sample.y === 'number' && Number.isFinite(sample.y) && sample.y >= 0 && sample.y <= 1,
      `${label}[${index}].y must be within 0..1, got ${sample.y}`,
    );
    ok(
      typeof sample.t === 'number' && Number.isFinite(sample.t) && sample.t >= 0,
      `${label}[${index}].t must be a non-negative finite number, got ${sample.t}`,
    );
  }
}

function checkClicks(clicks) {
  checkSamples(clicks, 'telemetry.clicks');
  for (const [index, click] of clicks.entries()) {
    ok(
      Number.isInteger(click.n) && click.n >= 1,
      `telemetry.clicks[${index}].n must be a positive integer, got ${click.n}`,
    );
  }
}

/** Assert `.k-success`, the ticket and the verified event after a PASS. */
async function expectSuccess(page, requests, expectedValue) {
  await waitForState(page, 'success');
  equal(await page.locator('.k-success').count(), 1, 'success panel should be rendered');
  equal(
    await page.locator('.k-success').getAttribute('role'),
    'status',
    'success panel must be a status region',
  );
  ok(
    (await page.locator('.k-success__title').innerText()).trim().length > 0,
    'success title should have visible text',
  );
  equal(requests.verify.length, 1, 'exactly one /v1/verify request expected');
  equal(
    requests.verify[0].body.challengeId,
    CHALLENGE_ID,
    'verify must target the loaded challenge',
  );
  if (expectedValue !== undefined) {
    deepEqual(
      requests.verify[0].body.answer,
      { kind: 'number', value: expectedValue },
      'verify answer should carry the chosen keypad value',
    );
  }
  equal(await readTicket(page), TICKET, 'exposed ticket should match the PASS response');
  const verified = eventsOf(await readEvents(page), 'verified');
  equal(verified.length, 1, 'exactly one verified event expected');
  equal(verified[0].payload.ticket, TICKET, 'verified event ticket');
  equal(verified[0].payload.challengeId, CHALLENGE_ID, 'verified event challengeId');
  const state = await readState(page);
  equal(state.status, 'success', 'getState().status after PASS');
  equal(state.ticket, TICKET, 'getState().ticket after PASS');
  equal(
    await page.locator('.kestrel-captcha').getAttribute('data-state'),
    'success',
    'root data-state after PASS',
  );
}

// ---------------------------------------------------------------------------
// axe-core audits
// ---------------------------------------------------------------------------

async function loadAxe(page) {
  const alreadyLoaded = await page.evaluate(() => typeof window.axe !== 'undefined');
  if (!alreadyLoaded) await page.addScriptTag({ path: AXE_PATH });
}

async function axeAudit(page, label, selector = null) {
  await loadAxe(page);
  const raw = await page.evaluate(async (target) => {
    const context = target ? document.querySelector(target) : document;
    if (!context) throw new Error(`axe target not found: ${target}`);
    const result = await window.axe.run(context, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
      resultTypes: ['violations', 'incomplete', 'passes'],
    });
    const contrastPass = result.passes.find((rule) => rule.id === 'color-contrast');
    const contrastIncomplete = result.incomplete.find((rule) => rule.id === 'color-contrast');
    const contrastViolation = result.violations.find((rule) => rule.id === 'color-contrast');
    return {
      engine: `${result.testEngine.name} ${result.testEngine.version}`,
      passes: result.passes.length,
      violations: result.violations.map((rule) => ({
        id: rule.id,
        impact: rule.impact,
        help: rule.help,
        nodes: rule.nodes.map((node) => ({
          target: node.target.join(' '),
          summary: node.failureSummary ?? '',
        })),
      })),
      incomplete: result.incomplete.map((rule) => ({
        id: rule.id,
        impact: rule.impact,
        help: rule.help,
        nodes: rule.nodes.length,
      })),
      colorContrast: {
        passingNodes: contrastPass ? contrastPass.nodes.length : 0,
        incompleteNodes: contrastIncomplete ? contrastIncomplete.nodes.length : 0,
        violationNodes: contrastViolation ? contrastViolation.nodes.length : 0,
      },
    };
  }, selector);

  const severe = raw.violations.filter(
    (violation) =>
      violation.impact === 'serious' || violation.impact === 'critical' || violation.impact == null,
  );
  const other = raw.violations.filter(
    (violation) => violation.impact === 'moderate' || violation.impact === 'minor',
  );
  const incompleteContrast = raw.incomplete.filter((item) => item.id === 'color-contrast');

  axeAudits.push({ label, ...raw, severe: severe.length, other: other.length });
  console.log(
    `[axe] ${label}: ${raw.violations.length} violation(s) [${severe.length} serious/critical, ${other.length} moderate/minor], ` +
      `${raw.incomplete.length} incomplete, ${raw.passes} rule(s) passed; color-contrast nodes: ` +
      `${raw.colorContrast.passingNodes} passed, ${raw.colorContrast.incompleteNodes} incomplete, ` +
      `${raw.colorContrast.violationNodes} violated; ${raw.engine}; tags=wcag2a,wcag2aa`,
  );
  for (const violation of raw.violations) {
    console.log(`        - ${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help}`);
    for (const node of violation.nodes.slice(0, 5)) {
      console.log(`          ${node.target}: ${node.summary.split('\n')[0]}`);
    }
  }
  for (const item of raw.incomplete) {
    console.log(
      `        ? incomplete ${item.id} (${item.impact ?? 'unknown'}, ${item.nodes} node(s)): ${item.help}`,
    );
  }

  ok(
    severe.length === 0,
    `axe [${label}] serious/critical violations: ${severe.map((v) => v.id).join(', ')}`,
  );
  ok(
    incompleteContrast.length === 0,
    `axe [${label}] could not determine color-contrast reliably (incomplete result)`,
  );
  return raw;
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const scenarios = [
  {
    name: 'inline ready: valid PNG data URL renders the 8-key number pad',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await waitReady(page);
      const root = page.locator('.kestrel-captcha');
      equal(await page.locator('.k-number-pad').count(), 1, 'one number pad should be rendered');
      equal(await root.getAttribute('data-mode'), 'inline', 'root data-mode');
      equal(await root.getAttribute('data-appearance'), 'light', 'root data-appearance');
      equal(await root.getAttribute('data-locale'), 'en-US', 'root data-locale');
      equal(await root.getAttribute('data-interaction'), 'number', 'root data-interaction');
      equal(await root.getAttribute('data-challenge-type'), 'SHAPE_COUNT', 'root challenge type');
      equal(await page.locator('.k-title').innerText(), 'Kestrel verification', 'visible title');
      equal(await page.locator('.k-prompt').innerText(), PROMPT_TEXT, 'visible prompt');

      const values = await page
        .locator('.k-number-key')
        .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-value')));
      deepEqual(values, ['1', '2', '3', '4', '5', '6', '7', '8'], 'keypad values 1..8');
      equal(
        await page.locator('.k-number-key[data-value="1"]').getAttribute('aria-label'),
        'Number 1',
        'keypad accessible name',
      );

      const image = page.locator('.k-canvas__bg');
      const source = await image.getAttribute('src');
      ok(
        typeof source === 'string' && source.startsWith('data:image/png;base64,'),
        `rendered background must be the validated PNG data URL, got ${source}`,
      );
      equal(await image.getAttribute('alt'), '', 'decorative background alt');
      equal(await image.getAttribute('aria-hidden'), 'true', 'decorative background aria-hidden');
      const naturalWidth = await image.evaluate(async (element) => {
        if (!element.complete) {
          await new Promise((resolve) => {
            element.addEventListener('load', resolve, { once: true });
            element.addEventListener('error', resolve, { once: true });
          });
        }
        return element.naturalWidth;
      });
      ok(naturalWidth > 0, `PNG data URL should decode, naturalWidth=${naturalWidth}`);
      equal(await page.locator('.k-canvas').getAttribute('role'), 'img', 'canvas wrapper role');
      equal(
        await page.locator('.k-canvas').getAttribute('aria-label'),
        PROMPT_TEXT,
        'canvas wrapper accessible name',
      );

      equal(requests.challenge.length, 1, 'exactly one challenge request');
      equal(requests.verify.length, 0, 'no verify request before an answer');
      const body = requests.challenge[0].body;
      equal(body.apiVersion, '1.0', 'challenge apiVersion');
      equal(body.scene, 'browser-e2e', 'challenge scene');
      equal(body.locale, 'en-US', 'challenge locale');
      equal(body.client.sdkVersion, SDK_VERSION, 'challenge sdkVersion');
      equal(body.client.language, 'en-US', 'challenge client.language');
      equal(body.client.signals.language, 'en-US', 'full telemetry language signal');
      ok(
        body.client.signals && Object.keys(body.client.signals).length > 0,
        'full telemetry should send collected signals',
      );
      ok(!('privacyMode' in body), 'challenge request must not carry privacyMode');
      equal(
        requests.challenge[0].headers['content-type'],
        'application/json',
        'challenge content-type',
      );

      const loaded = eventsOf(await readEvents(page), 'loaded');
      equal(loaded.length, 1, 'one loaded event');
      equal(loaded[0].payload.challengeId, CHALLENGE_ID, 'loaded event challengeId');
      equal(loaded[0].payload.type, 'SHAPE_COUNT', 'loaded event type');
      const state = await readState(page);
      equal(state.status, 'ready', 'getState().status');
      equal(state.interaction, 'number', 'getState().interaction');

      await axeAudit(page, 'inline ready (light)', null);
    },
  },
  {
    name: 'image safety: remote background URL is rejected before any request',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    challenge: numberChallenge('https://example.invalid/pixel.png'),
    async run({ page, requests }) {
      await page.locator('.k-error-panel').waitFor({ state: 'visible' });
      await waitForState(page, 'error');
      equal(
        await page.locator('.k-error-panel').getAttribute('role'),
        'alert',
        'load error panel role',
      );
      ok(
        (await page.locator('.k-error-title').innerText()).trim().length > 0,
        'error title should have visible text',
      );
      ok(
        (await page.locator('.k-error-message').innerText()).trim().length > 0,
        'error message should have visible text',
      );
      equal(await page.locator('.k-retry').count(), 1, 'error state shows a retry button');
      equal(await page.locator('img').count(), 0, 'no <img> may be rendered for a rejected image');
      ok(
        !(await page.content()).includes('example.invalid'),
        'the rejected remote URL must not leak into the DOM',
      );

      const events = await readEvents(page);
      const errors = eventsOf(events, 'error');
      equal(errors.length, 1, 'one error event expected');
      equal(errors[0].payload.code, 'KESTREL_BAD_RESPONSE', 'structured error code');
      ok(
        !events.some((event) => event.type === 'loaded' || event.type === 'verified'),
        'invalid challenge must not emit loaded/verified',
      );
      const state = await readState(page);
      equal(state.status, 'error', 'getState().status');
      equal(state.challengeId, null, 'no challenge id after rejecting the payload');
      equal(state.error.code, 'KESTREL_BAD_RESPONSE', 'getState().error.code');
      await page.waitForTimeout(250);
      equal(requests.challenge.length, 1, 'load errors must not auto-loop challenge requests');
      equal(requests.verify.length, 0, 'no verify request after a rejected challenge');

      await axeAudit(page, 'inline load error (light)', null);
    },
  },
  {
    name: 'image safety: SVG data URL background is rejected and never rendered',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    challenge: numberChallenge(SVG_DATA_URL),
    async run({ page, requests }) {
      await page.locator('.k-error-panel').waitFor({ state: 'visible' });
      await waitForState(page, 'error');
      const events = await readEvents(page);
      const errors = eventsOf(events, 'error');
      equal(errors.length, 1, 'one error event expected for the SVG data URL');
      equal(errors[0].payload.code, 'KESTREL_BAD_RESPONSE', 'SVG image error code');
      equal(await page.locator('img').count(), 0, 'no <img> may be rendered for a rejected SVG');
      ok(
        !(await page.content()).includes('svg+xml'),
        'the SVG data URL must not leak into the DOM',
      );
      equal(requests.verify.length, 0, 'no verify request after a rejected challenge');
      equal((await readState(page)).status, 'error', 'error state after SVG rejection');
    },
  },
  {
    name: 'number keypad: real mouse clicks are sampled with bounded coordinates',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await waitReady(page);
      const rootBox = await page.locator('.k-number').boundingBox();
      const keyBox = await page.locator('.k-number-key[data-value="5"]').boundingBox();
      ok(rootBox && keyBox, 'keypad geometry should be measurable');
      await page.mouse.move(rootBox.x + rootBox.width * 0.2, rootBox.y + rootBox.height * 0.2);
      await page.mouse.move(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2, {
        steps: 12,
      });
      await page.mouse.click(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2);

      await expectSuccess(page, requests, 5);
      const telemetry = requests.verify[0].body.telemetry;
      equal(telemetry.schema, 'track.v1', 'telemetry schema');
      equal(telemetry.locale, 'en-US', 'telemetry locale');
      equal(telemetry.signals.language, 'en-US', 'verify signals language');
      ok(!('privacyMode' in telemetry), 'full telemetry must not carry privacyMode');
      ok(
        typeof telemetry.durationMs === 'number' && telemetry.durationMs > 0,
        `durationMs must be positive after a real interaction, got ${telemetry.durationMs}`,
      );
      checkClicks(telemetry.clicks);
      equal(telemetry.clicks[0].n, 1, 'first click sample index');
      checkSamples(telemetry.pointer, 'telemetry.pointer');
      ok(telemetry.pointer.length >= 2, 'real mouse movement should produce pointer samples');
    },
  },
  {
    name: 'number keypad: Enter on a focused key submits and emits a click sample',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await waitReady(page);
      const key = page.locator('.k-number-key[data-value="2"]');
      await key.focus();
      ok(
        await page.evaluate(() => document.activeElement?.getAttribute('data-value') === '2'),
        'keypad key 2 must receive keyboard focus',
      );
      await page.keyboard.press('Enter');
      await expectSuccess(page, requests, 2);
      const telemetry = requests.verify[0].body.telemetry;
      checkClicks(telemetry.clicks);
      equal(telemetry.clicks.length, 1, 'keyboard Enter should emit exactly one click sample');
      const click = telemetry.clicks[0];
      ok(
        click.x > 0 && click.x < 1 && click.y > 0 && click.y < 1,
        `keyboard click sample must use the activated key centre, got (${click.x}, ${click.y})`,
      );
      ok(telemetry.durationMs > 0, 'keyboard submission should still have positive durationMs');
    },
  },
  {
    name: 'number keypad: Space on a focused key submits and emits a click sample',
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await waitReady(page);
      const key = page.locator('.k-number-key[data-value="6"]');
      await key.focus();
      ok(
        await page.evaluate(() => document.activeElement?.getAttribute('data-value') === '6'),
        'keypad key 6 must receive keyboard focus',
      );
      await page.keyboard.press('Space');
      await expectSuccess(page, requests, 6);
      const telemetry = requests.verify[0].body.telemetry;
      checkClicks(telemetry.clicks);
      equal(telemetry.clicks.length, 1, 'keyboard Space should emit exactly one click sample');
      const click = telemetry.clicks[0];
      ok(
        click.x > 0 && click.x < 1 && click.y > 0 && click.y < 1,
        `keyboard click sample must use the activated key centre, got (${click.x}, ${click.y})`,
      );
      ok(telemetry.durationMs > 0, 'keyboard submission should still have positive durationMs');
    },
  },
  {
    name: 'privacy off: real interaction sends empty signals/telemetry but still passes',
    config: { locale: 'en-US', telemetryLevel: 'off' },
    async run({ page, requests }) {
      await waitReady(page);
      const keyBox = await page.locator('.k-number-key[data-value="4"]').boundingBox();
      ok(keyBox, 'keypad key 4 geometry should be measurable');
      await page.mouse.move(keyBox.x + 4, keyBox.y + 4);
      await page.mouse.move(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2, {
        steps: 10,
      });
      await page.mouse.click(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height / 2);

      await expectSuccess(page, requests, 4);
      const challengeBody = requests.challenge[0].body;
      deepEqual(challengeBody.client.signals, {}, 'off challenge client.signals must be {}');
      equal(challengeBody.client.timezone, 'UTC', 'off challenge timezone placeholder');
      ok(
        !JSON.stringify(challengeBody).includes('automationHints'),
        'off challenge request must not contain automationHints',
      );
      ok(
        !JSON.stringify(challengeBody).includes('privacyMode'),
        'challenge requests never carry privacyMode',
      );

      const verifyBody = requests.verify[0].body;
      const telemetry = verifyBody.telemetry;
      equal(telemetry.schema, 'track.v1', 'off telemetry keeps the track.v1 envelope');
      equal(telemetry.privacyMode, 'off', 'off verify telemetry privacyMode');
      equal(telemetry.durationMs, 0, 'off verify telemetry durationMs');
      deepEqual(telemetry.pointer, [], 'off verify telemetry pointer list');
      deepEqual(telemetry.clicks, [], 'off verify telemetry click list');
      deepEqual(telemetry.signals, {}, 'off verify telemetry signals');
      equal(telemetry.locale, 'en-US', 'off verify telemetry locale');
      ok(
        !JSON.stringify(verifyBody).includes('automationHints'),
        'off verify request must not contain automationHints',
      );
      equal(requests.challenge.length, 1, 'one challenge request for the off scenario');
      equal(requests.verify.length, 1, 'one verify request for the off scenario');
    },
  },
  {
    name: 'deferred modal: open -> dialog focus/scroll lock -> Escape restores everything',
    config: { locale: 'en-US', mode: 'modal', autoLoad: false, tallPage: true },
    async run({ page, requests }) {
      await page.waitForTimeout(300);
      equal(requests.challenge.length, 0, 'autoLoad=false modal must not request before open()');
      equal(await page.locator('.kestrel-captcha').count(), 0, 'deferred modal renders no card');
      equal((await readState(page)).status, 'idle', 'deferred modal starts idle');

      const trigger = page.locator('[data-testid="open-trigger"]');
      equal(await trigger.count(), 1, 'external trigger button exists');
      await page.mouse.move(30, 30);
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(200);
      const scrollBefore = await page.evaluate(() => window.scrollY);
      ok(scrollBefore > 0, `harness page should scroll before opening (scrollY=${scrollBefore})`);
      await page.evaluate(() => window.scrollTo(0, 0));

      await trigger.click();
      await waitForState(page, 'ready');
      equal(requests.challenge.length, 1, 'open() triggers exactly one challenge request');
      const dialog = page.locator('.k-card[role="dialog"]');
      equal(await dialog.count(), 1, 'modal exposes role=dialog');
      equal(await dialog.getAttribute('aria-modal'), 'true', 'dialog aria-modal');
      const labelledBy = await dialog.getAttribute('aria-labelledby');
      ok(labelledBy, 'dialog must be labelled by its title id');
      equal(
        await page.evaluate((id) => document.getElementById(id)?.textContent ?? '', labelledBy),
        'Kestrel verification',
        'dialog accessible name comes from the visible title',
      );
      ok(
        await page.evaluate(() => {
          const card = document.querySelector('.k-card[role="dialog"]');
          return Boolean(card && card.contains(document.activeElement));
        }),
        'initial focus must be inside the dialog',
      );
      equal(
        await page.evaluate(() => document.body.style.overflow),
        'hidden',
        'body overflow locked while the modal is open',
      );
      await page.mouse.move(20, 20);
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(200);
      equal(await page.evaluate(() => window.scrollY), 0, 'wheel must not scroll the locked page');

      for (let index = 0; index < 12; index += 1) {
        await page.keyboard.press('Tab');
        ok(
          await page.evaluate(() => {
            const card = document.querySelector('.k-card[role="dialog"]');
            return Boolean(card && card.contains(document.activeElement));
          }),
          `Tab #${index + 1} must keep focus inside the dialog`,
        );
      }
      for (let index = 0; index < 3; index += 1) {
        await page.keyboard.press('Shift+Tab');
        ok(
          await page.evaluate(() => {
            const card = document.querySelector('.k-card[role="dialog"]');
            return Boolean(card && card.contains(document.activeElement));
          }),
          `Shift+Tab #${index + 1} must keep focus inside the dialog`,
        );
      }

      await axeAudit(page, 'modal open (light)', '.k-card');

      await page.keyboard.press('Escape');
      await page.locator('.k-card').waitFor({ state: 'detached' });
      await page.waitForFunction(
        () => document.activeElement?.getAttribute('data-testid') === 'open-trigger',
      );
      equal(await page.locator('.kestrel-captcha').count(), 0, 'Escape removes the modal DOM');
      equal(
        await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length),
        0,
        'no dialog remains after Escape',
      );
      ok(
        await page.evaluate(
          () => document.activeElement === document.querySelector('[data-testid="open-trigger"]'),
        ),
        'focus returns to the trigger after Escape',
      );
      equal(
        await page.evaluate(() => document.body.style.overflow),
        '',
        'inline body overflow restored after Escape',
      );
      ok(
        (await page.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden',
        'computed body overflow is no longer hidden after Escape',
      );
      const closed = eventsOf(await readEvents(page), 'closed');
      equal(closed.length, 1, 'exactly one closed event after Escape');
      equal(requests.verify.length, 0, 'closing without answering sends no verify request');
      await page.waitForTimeout(300);
      equal(requests.challenge.length, 1, 'closing must not trigger another challenge load');
      equal(
        await page.locator('.k-overlay, [role="alert"]').count(),
        0,
        'no overlay leaks after close',
      );
    },
  },
  {
    name: 'responsive layout: 1440x900 has no horizontal overflow and keys are operable',
    viewport: { width: 1440, height: 900 },
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await checkResponsiveLayout(page, requests, 1440, 900, 3, 'Enter');
    },
  },
  {
    name: 'responsive layout: 390x844 has no horizontal overflow and keys are operable',
    viewport: { width: 390, height: 844 },
    config: { locale: 'en-US', scene: 'browser-e2e' },
    async run({ page, requests }) {
      await checkResponsiveLayout(page, requests, 390, 844, 7, 'Space');
    },
  },
  {
    name: 'requestTimeoutMs: a 1000 ms timeout aborts a slow challenge request',
    config: { locale: 'en-US', requestTimeoutMs: 1000 },
    challengeDelayMs: 1600,
    async run({ page, requests }) {
      await waitForState(page, 'error');
      await page.locator('.k-error-panel').waitFor({ state: 'visible' });
      const events = await readEvents(page);
      const errors = eventsOf(events, 'error');
      equal(errors.length, 1, 'one transport error event expected for the timeout');
      equal(errors[0].payload.code, 'KESTREL_TIMEOUT', 'timeout error code');
      equal(requests.challenge.length, 1, 'one challenge request for the timeout scenario');
      equal(requests.verify.length, 0, 'no verify request after a timed-out load');
      const state = await readState(page);
      equal(state.status, 'error', 'timeout renders the error state');
      equal(state.error.code, 'KESTREL_TIMEOUT', 'getState().error.code for the timeout');
      const elapsed = errors[0].at - requests.challenge[0].at;
      ok(elapsed >= 800, `timeout fired too early: ${elapsed} ms after the request`);
      ok(
        (await page.locator('.k-error-message').innerText()).trim().length > 0,
        'timeout error message should have visible text',
      );
    },
  },
];

/** Shared layout/focus assertions for the two real viewport scenarios. */
async function checkResponsiveLayout(page, requests, width, height, value, activationKey) {
  await waitReady(page);
  const metrics = await page.evaluate(() => {
    const card = document.querySelector('.k-card').getBoundingClientRect();
    const keys = Array.from(document.querySelectorAll('.k-number-key')).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        value: element.getAttribute('data-value'),
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      };
    });
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      card: { left: card.left, right: card.right, width: card.width },
      keys,
    };
  });
  equal(metrics.innerWidth, width, 'viewport width');
  equal(metrics.innerHeight, height, 'viewport height');
  ok(
    metrics.documentScrollWidth <= metrics.innerWidth,
    `document scrollWidth ${metrics.documentScrollWidth} exceeds viewport ${metrics.innerWidth}`,
  );
  ok(
    metrics.bodyScrollWidth <= metrics.innerWidth,
    `body scrollWidth ${metrics.bodyScrollWidth} exceeds viewport ${metrics.innerWidth}`,
  );
  ok(metrics.card.left >= 0, `card left edge ${metrics.card.left} is outside the viewport`);
  ok(
    metrics.card.right <= metrics.innerWidth + 0.5,
    `card right edge ${metrics.card.right} exceeds viewport ${metrics.innerWidth}`,
  );
  ok(metrics.card.width <= 420.5, `card width ${metrics.card.width} exceeds its 420px max-width`);
  equal(metrics.keys.length, 8, 'all eight keypad keys rendered');
  for (const key of metrics.keys) {
    ok(
      key.left >= 0 && key.right <= metrics.innerWidth + 0.5,
      `keypad key ${key.value} overflows horizontally: left=${key.left}, right=${key.right}`,
    );
    ok(
      key.width >= 44 && key.height >= 44,
      `keypad key ${key.value} is smaller than 44x44 CSS px (${key.width}x${key.height})`,
    );
  }

  const refresh = page.locator('.k-icon-btn').first();
  equal(await refresh.count(), 1, 'refresh button is rendered in the ready state');
  await refresh.focus();
  ok(
    await page.evaluate(() => document.activeElement?.classList.contains('k-icon-btn') === true),
    'refresh button should be focusable',
  );
  const key = page.locator(`.k-number-key[data-value="${value}"]`);
  await key.focus();
  ok(
    await page.evaluate(
      (expected) => document.activeElement?.getAttribute('data-value') === expected,
      String(value),
    ),
    `keypad key ${value} should be focusable`,
  );
  await page.keyboard.press(activationKey);
  await expectSuccess(page, requests, value);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function runScenario(browser, baseUrl, scenario) {
  const startedAt = Date.now();
  const assertionsBefore = assertionCount;
  const context = await browser.newContext({
    viewport: scenario.viewport ?? { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  const pageErrors = [];
  const consoleErrors = [];
  const pageRequests = [];
  const externalRequests = [];
  const requests = { challenge: [], verify: [] };

  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('request', (request) => pageRequests.push(request.url()));

  await page.route('**/*', async (route) => {
    const request = route.request();
    const rawUrl = request.url();
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      externalRequests.push(rawUrl);
      await route.abort().catch(() => {});
      return;
    }

    if (url.protocol === 'http:' || url.protocol === 'https:') {
      if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
        externalRequests.push(rawUrl);
        await route.abort('blockedbyclient').catch(() => {});
        return;
      }
      if (url.pathname === '/kestrel/v1/challenge' || url.pathname === '/kestrel/v1/verify') {
        let body = null;
        try {
          body = request.postData() ? JSON.parse(request.postData()) : null;
        } catch {
          body = request.postData();
        }
        const record = { at: Date.now(), headers: request.headers(), body };
        if (url.pathname.endsWith('/challenge')) {
          requests.challenge.push(record);
          if (scenario.challengeDelayMs) await sleep(scenario.challengeDelayMs);
          try {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(scenario.challenge ?? numberChallenge()),
            });
          } catch {
            // The client aborted the request (for example after its timeout).
          }
        } else {
          requests.verify.push(record);
          await route
            .fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(scenario.verify ?? passResponse()),
            })
            .catch(() => {});
        }
        return;
      }
    } else if (url.protocol !== 'data:' && url.protocol !== 'blob:') {
      externalRequests.push(rawUrl);
      await route.abort().catch(() => {});
      return;
    }
    await route.continue().catch(() => {});
  });

  await page.addInitScript((config) => {
    window.__KESTREL_TEST_CONFIG__ = config;
  }, scenario.config ?? {});

  let failure = null;
  try {
    await page.goto(baseUrl, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__KESTREL_TEST__), undefined, {
      timeout: 30000,
    });
    await scenario.run({ page, requests });
    ok(pageErrors.length === 0, `unexpected pageerror(s): ${pageErrors.join(' | ')}`);
    ok(
      externalRequests.length === 0,
      `blocked external request(s): ${externalRequests.join(', ')}`,
    );
    const remotePageRequests = pageRequests.filter((rawUrl) => {
      if (!/^https?:\/\//i.test(rawUrl)) return false;
      return new URL(rawUrl).hostname !== '127.0.0.1';
    });
    ok(
      remotePageRequests.length === 0,
      `non-local page request(s): ${remotePageRequests.join(', ')}`,
    );
    ok(consoleErrors.length === 0, `unexpected console error(s): ${consoleErrors.join(' | ')}`);
  } catch (error) {
    failure = error;
  } finally {
    await context.close().catch(() => {});
  }

  const durationMs = Date.now() - startedAt;
  const assertions = assertionCount - assertionsBefore;
  if (failure) {
    results.push({ name: scenario.name, ok: false, assertions, durationMs, error: failure });
    console.log(`✗ ${scenario.name} — ${assertions} assertion(s), ${durationMs} ms`);
    console.log(`  ${failure instanceof Error ? failure.message : String(failure)}`);
  } else {
    results.push({ name: scenario.name, ok: true, assertions, durationMs });
    console.log(`✓ ${scenario.name} — ${assertions} assertion(s), ${durationMs} ms`);
  }
}

async function main() {
  const startedAt = Date.now();
  let chromePath;
  try {
    chromePath = discoverChrome();
  } catch (error) {
    console.error(`[browser] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }
  if (!chromePath) {
    console.log(
      '[browser] SKIP — no Chrome/Chromium executable found. Install Google Chrome or set ' +
        'KESTREL_E2E_CHROME (or CHROME_PATH) to the browser executable. Use --require-chrome or ' +
        'KESTREL_E2E_REQUIRE_BROWSER=1 to make a missing browser fail CI instead of skipping.',
    );
    if (REQUIRE_CHROME) {
      console.error('[browser] a required browser was not found.');
      process.exitCode = 1;
    }
    return;
  }
  console.log(`[browser] Chrome executable: ${chromePath}`);

  let server = null;
  let browser = null;
  try {
    server = await createServer({
      root: HARNESS_ROOT,
      configFile: false,
      cacheDir: join(SDK_ROOT, 'node_modules', '.vite-browser'),
      plugins: [vue()],
      logLevel: 'error',
      clearScreen: false,
      server: {
        host: '127.0.0.1',
        port: 0,
        strictPort: false,
        hmr: false,
        open: false,
        watch: null,
        fs: { allow: [SDK_ROOT] },
      },
      optimizeDeps: { noDiscovery: true, include: ['vue'] },
    });
    await server.listen();
    await server.warmupRequest('/main.js');
    await server.warmupRequest('/main.js');
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Vite server has no TCP port');
    const baseUrl = `http://127.0.0.1:${address.port}/`;
    console.log(`[browser] Vite dev server: ${baseUrl}`);

    browser = await chromium.launch({ executablePath: chromePath, headless: true });
    console.log(`[browser] engine: ${browser.version()} (headless)`);

    for (const scenario of scenarios) {
      await runScenario(browser, baseUrl, scenario);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
  }

  const failed = results.filter((result) => !result.ok);
  const totalMs = Date.now() - startedAt;
  const violations = axeAudits.reduce((sum, audit) => sum + audit.violations.length, 0);
  const severe = axeAudits.reduce((sum, audit) => sum + audit.severe, 0);
  const incomplete = axeAudits.reduce((sum, audit) => sum + audit.incomplete.length, 0);
  console.log('[browser] ----------------------------------------------------------------------');
  console.log(
    `[browser] ${failed.length === 0 ? 'PASS' : 'FAIL'} — ${results.length} scenarios, ${assertionCount} assertions, ` +
      `${axeAudits.length} axe audits, ${violations} axe violation(s) [${severe} serious/critical], ` +
      `${incomplete} incomplete, ${(totalMs / 1000).toFixed(1)} s`,
  );
  if (failed.length > 0) {
    console.error(`[browser] ${failed.length} scenario(s) failed.`);
    process.exitCode = 1;
  }
}

await main().catch((error) => {
  console.error('[browser] FATAL', error);
  process.exitCode = 1;
});
