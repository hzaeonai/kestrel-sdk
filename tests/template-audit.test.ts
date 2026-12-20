import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getCopy } from '../src/i18n';

const here = dirname(fileURLToPath(import.meta.url));
const sdkRoot = join(here, '..');
const componentsDir = join(sdkRoot, 'src', 'components');
const componentFiles = readdirSync(componentsDir)
  .filter((name) => name.endsWith('.vue'))
  .sort();
const sources = new Map(
  componentFiles.map((name) => [name, readFileSync(join(componentsDir, name), 'utf8')]),
);
const styles = readFileSync(join(sdkRoot, 'src', 'styles.css'), 'utf8');
const composablesDir = join(sdkRoot, 'src', 'composables');
const composables = new Map(
  readdirSync(composablesDir)
    .filter((name) => name.endsWith('.ts'))
    .sort()
    .map((name) => [name, readFileSync(join(composablesDir, name), 'utf8')]),
);

function templateOf(source: string): string {
  const match = source.match(/<template>([\s\S]*)<\/template>/);
  return match ? match[1].replace(/<!--[\s\S]*?-->/g, '') : '';
}

function allCopyKeysUsed(): string[] {
  const used = new Set<string>();
  for (const source of sources.values()) {
    for (const match of source.matchAll(/copy(?:\.value)?\.([A-Za-z][A-Za-z0-9_]*)/g)) {
      used.add(match[1]);
    }
  }
  return [...used].sort();
}

const CJK = /[\u3400-\u9fff]/;

describe('component template locale audit', () => {
  it('contains all expected components', () => {
    expect(componentFiles).toEqual([
      'BrandMark.vue',
      'ClickInteraction.vue',
      'KestrelCaptcha.vue',
      'NumberPadInteraction.vue',
      'PairClickInteraction.vue',
      'RotateInteraction.vue',
      'SequenceClickInteraction.vue',
      'SlideInteraction.vue',
    ]);
  });

  it('never hardcodes CJK text in any component template or script', () => {
    for (const [name, source] of sources) {
      expect(CJK.test(source), `${name} contains hardcoded CJK text`).toBe(false);
    }
  });

  it('never hardcodes visible attribute text (aria-label / title / alt / placeholder)', () => {
    for (const [name, source] of sources) {
      const template = templateOf(source);
      for (const match of template.matchAll(
        /(?:^|\s)(aria-label|title|alt|placeholder)="([^"]*)"/g,
      )) {
        expect(match[2], `${name} hardcodes ${match[1]}="${match[2]}"`).toBe('');
      }
    }
  });

  it('does not bring back the old bilingual eyebrow or inline wordmark', () => {
    for (const [name, source] of sources) {
      expect(source, name).not.toContain('k-head__eyebrow');
      expect(source, name).not.toContain('Kestrel · 锐识');
      expect(source, name).not.toContain('Kestrel ·');
    }
  });

  it('resolves every copy key referenced by components in both locales', () => {
    const keys = allCopyKeysUsed();
    expect(keys.length).toBeGreaterThan(15);
    for (const locale of ['zh-CN', 'en-US'] as const) {
      const copy = getCopy(locale) as unknown as Record<string, string>;
      for (const key of keys) {
        expect(typeof copy[key], `${locale} copy.${key}`).toBe('string');
        expect(copy[key].length, `${locale} copy.${key}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('KestrelCaptcha template contract', () => {
  const source = sources.get('KestrelCaptcha.vue') ?? '';
  const template = templateOf(source);

  it('exposes the stable root hooks and state data attributes', () => {
    expect(template).toContain('class="kestrel-captcha"');
    expect(template).toContain('class="k-card"');
    expect(template).toContain(':data-state="status"');
    expect(template).toContain(":data-kestrel-ready=\"status === 'ready' ? 'true' : 'false'\"");
    expect(template).toContain(':data-locale="activeLocale"');
    expect(template).toContain(':data-interaction="challenge?.interaction"');
  });

  it('keeps the required safe selectors in the template', () => {
    for (const marker of [
      'class="k-title"',
      'class="k-head"',
      'class="k-prompt"',
      'class="k-success"',
      'class="k-error-panel"',
      'class="k-loading"',
      'class="k-foot"',
    ]) {
      expect(template, marker).toContain(marker);
    }
  });

  it('passes the normalised active locale to every interaction and request', () => {
    const session = composables.get('useCaptchaSession.ts') ?? '';
    expect(source).toContain('const activeLocale = computed(() => normalizeLocale(props.locale));');
    expect(template.match(/:locale="activeLocale"/g)).toHaveLength(6);
    expect(source).not.toContain(':locale="locale"');
    expect(source).not.toContain(':locale="props.locale"');
    expect(source).toContain('locale: activeLocale,');
    expect(session).toContain('locale: locale.value,');
    expect(session).toContain('getErrorMessage(code, locale.value, requestError.message)');
    expect(session).toContain("getErrorMessage('KESTREL_EXPIRED', locale.value)");
    expect(session).toContain('locale: () => locale.value,');
  });

  it('renders the timer and footer brand from localized copy', () => {
    expect(template).toContain(':aria-label="timerLabel"');
    expect(template).toContain(':title="timerLabel"');
    expect(template).toContain('{{ secondsText }}');
    expect(template).toContain('{{ copy.brand }}');
    expect(template).toContain(':title="copy.refresh"');
    expect(template).toContain(':aria-label="copy.refresh"');
    expect(template).toContain(':aria-label="copy.close"');
    expect(template).toContain(':title="copy.close"');
  });
});

describe('styles contract', () => {
  it('is self-contained with no remote imports or fonts', () => {
    expect(styles).not.toMatch(/@import\b/);
    expect(styles).not.toMatch(/url\(\s*['"]?https?:/);
    expect(styles).not.toMatch(/@font-face\b/);
    expect(styles).not.toMatch(/fonts\.googleapis|cdn\./i);
  });

  it('keeps every legacy --kst-* override token and the Kestrel UI 2.0 palette', () => {
    const legacyTokens = [
      '--kst-ink',
      '--kst-paper',
      '--kst-cobalt',
      '--kst-cobalt-strong',
      '--kst-signal',
      '--kst-ion',
      '--kst-text',
      '--kst-text-2',
      '--kst-text-3',
      '--kst-card-bg',
      '--kst-border',
      '--kst-border-strong',
      '--kst-rail',
      '--kst-surface',
      '--kst-surface-2',
      '--kst-icon-hover',
      '--kst-focus',
      '--kst-success',
      '--kst-success-bg',
      '--kst-success-border',
      '--kst-danger',
      '--kst-danger-bg',
      '--kst-danger-border',
      '--kst-warning',
      '--kst-warning-bg',
      '--kst-warning-border',
      '--kst-overlay-bg',
      '--kst-canvas-bg',
      '--kst-canvas-border',
      '--kst-handle-bg',
      '--kst-handle-fg',
      '--kst-handle-hover-bg',
      '--kst-primary-bg',
      '--kst-primary-fg',
      '--kst-primary-hover-bg',
      '--kst-marker-bg',
      '--kst-marker-fg',
      '--kst-shadow',
      '--kst-card-radius',
      '--kst-canvas-radius',
      '--kst-control-radius',
      '--kst-font',
      '--kst-font-mono',
    ];
    for (const token of legacyTokens) {
      expect(styles, `missing override token ${token}`).toMatch(new RegExp(`${token}\\s*:`));
    }
    for (const value of [
      '#101828',
      '#475467',
      '#667085',
      '#2563eb',
      '#1d4ed8',
      '#1e40af',
      '#eff4ff',
      '#bfd0ff',
      '#079455',
      '#ecfdf3',
      '#abefc6',
      '#dc6803',
      '#fffaeb',
      '#fedf89',
      '#d92d20',
      '#fef3f2',
      '#fecdca',
      '#e4e7ec',
      '#d0d5dd',
      '#f2f4f7',
      '#f9fafb',
      '#f6f7f9',
    ]) {
      expect(styles.toLowerCase(), `missing palette value ${value}`).toContain(value);
    }
  });

  it('keeps the stable structural selectors and state modifiers', () => {
    for (const selector of [
      '.kestrel-captcha .k-card',
      '.kestrel-captcha .k-canvas',
      '.kestrel-captcha .k-canvas--slide',
      '.kestrel-captcha .k-canvas--click',
      '.kestrel-captcha .k-canvas--rotate',
      '.kestrel-captcha .k-canvas--pair',
      '.kestrel-captcha .k-canvas--number',
      '.kestrel-captcha .k-slider-handle',
      '.kestrel-captcha .k-slider-fill',
      '.kestrel-captcha .k-slider-rail',
      '.kestrel-captcha .k-number-key',
      '.kestrel-captcha .k-number-pad',
      '.kestrel-captcha .k-clear-btn',
      '.kestrel-captcha .k-success',
      '.kestrel-captcha .k-error-panel',
      '.kestrel-captcha .k-overlay',
      '.kestrel-captcha .k-countdown.is-warning',
      '.kestrel-captcha .k-countdown.is-danger',
      '.kestrel-captcha .k-rotate__ring',
      '.kestrel-captcha .k-marker--pair',
    ]) {
      expect(styles, `missing selector ${selector}`).toContain(selector);
    }
    // Handle is 48px wide and the railwrap is inset by half of it (24px) so
    // the drag travel math (rect.width - handleWidth) stays exact.
    expect(styles).toMatch(/\.k-slider-handle\s*\{[^}]*width:\s*48px;/);
    expect(styles).toMatch(/\.k-slider-railwrap\s*\{[^}]*right:\s*24px;[^}]*left:\s*24px;/s);
  });

  it('keeps visible keyboard focus indicators on the card and controls', () => {
    expect(styles).toMatch(
      /\.kestrel-captcha :focus-visible\s*\{[^}]*outline:\s*2px solid var\(--kst-focus\);/s,
    );
    expect(styles).toMatch(/\.kestrel-captcha :focus-visible\s*\{[^}]*outline-offset:\s*2px;/s);
    expect(styles).toContain('.kestrel-captcha .k-card:focus-visible');
    expect(styles).toContain('.kestrel-captcha .k-canvas--click:focus-visible');
  });
});

describe('SDK security and wiring contracts', () => {
  const captcha = sources.get('KestrelCaptcha.vue') ?? '';
  const captchaTemplate = templateOf(captcha);
  const numberPad = sources.get('NumberPadInteraction.vue') ?? '';
  const numberPadTemplate = templateOf(numberPad);

  it('only binds <img :src> to validated challenge image data URLs', () => {
    let imageCount = 0;
    for (const [name, source] of sources) {
      const template = templateOf(source);
      expect(template, name).not.toContain('v-html');
      for (const match of template.matchAll(/<img\b[^>]*>/g)) {
        imageCount += 1;
        const tag = match[0];
        expect(tag, name).toMatch(/:src="challenge\.images\.(background|piece|inner)"/);
        expect(tag, name).not.toMatch(/\ssrc="/);
      }
    }
    expect(imageCount).toBe(8);
  });

  it('collects number-pad pointer/click samples before submission', () => {
    expect(numberPad).toContain("(event: 'pointer-sample', point: RelativePoint): void;");
    expect(numberPad).toContain("(event: 'click-sample', sample: ClickSample): void;");
    expect(numberPadTemplate).toContain('ref="rootEl"');
    expect(numberPadTemplate).toContain('@pointerdown="onPointerDown"');
    expect(numberPadTemplate).toContain('@pointermove="onPointerMove"');
    expect(numberPadTemplate).toContain('@click="choose(value, $event)"');

    const chooseStart = numberPad.indexOf('function choose(');
    expect(chooseStart).toBeGreaterThan(-1);
    const chooseEnd = numberPad.indexOf('\n}', chooseStart);
    const chooseBody = numberPad.slice(chooseStart, chooseEnd);
    const interactAt = chooseBody.indexOf("emit('interact')");
    const clickAt = chooseBody.indexOf("emit('click-sample'");
    const submitAt = chooseBody.indexOf("emit('submit'");
    expect(interactAt).toBeGreaterThanOrEqual(0);
    expect(clickAt).toBeGreaterThan(interactAt);
    expect(submitAt).toBeGreaterThan(clickAt);
  });

  it('wires number-pad telemetry events on the parent card', () => {
    const block = captchaTemplate.match(/<NumberPadInteraction[\s\S]*?\/>/)?.[0] ?? '';
    expect(block).toContain('@interact="handleInteract"');
    expect(block).toContain('@pointer-sample="handlePointerSample"');
    expect(block).toContain('@click-sample="handleClickSample"');
    expect(block).toContain('@submit="onInteractionSubmit"');
  });

  it('passes the validated requestTimeoutMs to both protocol requests', () => {
    const session = composables.get('useCaptchaSession.ts') ?? '';
    expect(captcha).toContain('requestTimeoutMs: 30000');
    expect(captcha).toContain('normalizeRequestTimeoutMs(props.requestTimeoutMs)');
    expect(captcha).toMatch(/requestTimeoutMs:\s*effectiveRequestTimeoutMs/);
    expect(captcha).toContain('props.requestTimeoutMs');
    expect(session.match(/timeoutMs: requestTimeoutMs\.value/g)).toHaveLength(2);
  });

  it('guards behavioural sampling and signals when telemetry is off', () => {
    const session = composables.get('useCaptchaSession.ts') ?? '';
    const telemetry = composables.get('useBehaviorTelemetry.ts') ?? '';
    expect(captcha).toContain('normalizeTelemetryLevel(props.telemetryLevel)');
    expect(captcha).toMatch(/telemetryLevel:\s*effectiveTelemetryLevel/);
    expect(session).toContain('telemetryLevel: telemetryLevel.value,');
    expect(session).toContain('telemetry: telemetry.snapshot(),');
    expect((telemetry.match(/if \(!isActive\(\)\) return;/g) ?? []).length).toBeGreaterThanOrEqual(
      4,
    );
    expect(telemetry).toContain('buildVerifyTelemetry({');
    expect(telemetry).toContain('startTime: isActive ? interactionStartedAt : null,');
    expect(telemetry).toContain('pointer: isActive ? pointerTrack : [],');
    expect(telemetry).toContain('clicks: isActive ? clickTrack : [],');
    expect(telemetry).toContain('endTime: isActive ? now() : undefined,');
  });

  it('delegates click selection, keyboard targeting and timers to one shared composable', () => {
    const clickPad = composables.get('useClickPad.ts') ?? '';
    for (const name of [
      'ClickInteraction.vue',
      'SequenceClickInteraction.vue',
      'PairClickInteraction.vue',
    ]) {
      const component = sources.get(name) ?? '';
      expect(component, name).toContain("from '../composables/useClickPad'");
      expect(component, name).toContain('useClickPad<');
      expect(component, name).not.toContain('setTimeout(');
      expect(component, name).not.toContain('onBeforeUnmount');
    }
    expect((clickPad.match(/setTimeout\(/g) ?? []).length).toBe(1);
    expect(clickPad).toContain('onBeforeUnmount');
    expect(clickPad).toContain('replaceOnPick');
    expect(clickPad).toContain('submitDelayMs');
  });

  it('keeps request lifecycle wiring out of the root SFC', () => {
    const session = composables.get('useCaptchaSession.ts') ?? '';
    expect(captcha).not.toContain('new AbortController');
    expect(captcha).not.toContain('setTimeout(');
    expect(captcha).not.toContain('setInterval(');
    expect(session).toContain('new AbortController');
    expect(session).toContain('setTimeout(');
    expect(session).toContain('useCountdown({ onExpire: expireCurrentChallenge })');
    expect(session).toContain('useModalFocus({ cardEl })');
  });

  it('never persists tickets or logs them from any SDK source file', () => {
    const topLevel = readdirSync(join(sdkRoot, 'src'))
      .filter((name) => name.endsWith('.ts'))
      .map((name) => readFileSync(join(sdkRoot, 'src', name), 'utf8'));
    const allSources = [...topLevel, ...sources.values(), ...composables.values()];
    for (const text of allSources) {
      expect(text).not.toMatch(/\blocalStorage\b|\bsessionStorage\b|document\.cookie/);
      expect(text).not.toMatch(/\bconsole\.(log|warn|error|info|debug)\b/);
    }
  });
});
