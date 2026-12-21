# Theming guide

**English** | [简体中文](zh-CN/THEMING.md)

The SDK ships one self-contained stylesheet, a set of `--kst-*` custom
properties and a stable set of class names. This guide lists every token and its
default value, explains how to override colors and shape for light and dark
appearance, covers sizing and reduced motion, and documents the CSS hooks you can
rely on. The examples use the English screenshots; the Chinese guide shows the
Chinese ones.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="screenshots/en/widget-slider.png" width="420" alt="The Kestrel slider challenge in light appearance." />
      <br />
      <sub><strong>Slider</strong> — primary actions, rail fill and the 48×40px handle.</sub>
    </td>
    <td align="center" width="50%">
      <img src="screenshots/en/widget-count.png" width="420" alt="The Kestrel counting challenge with its number keypad." />
      <br />
      <sub><strong>Count</strong> — the 4-column keypad, canvas radius and secondary text.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="screenshots/en/widget-success.png" width="420" alt="The Kestrel success state using the success tokens." />
      <br />
      <sub><strong>Success</strong> — the green success token group.</sub>
    </td>
    <td align="center" width="50%">
      <img src="screenshots/en/widget-error.png" width="420" alt="The Kestrel error state using the danger tokens." />
      <br />
      <sub><strong>Error</strong> — the red danger token group and retry button.</sub>
    </td>
  </tr>
</table>

## Brand identity

The card displays the built-in Kestrel mark by default. Set `:show-branding="false"` to hide all branding, including the header, footer and idle marks. To show your own logo or text, keep branding enabled and supply the `#brand` slot. The slot appears in the header and replaces all built-in marks.

```vue
<KestrelCaptcha api-base="/kestrel" scene="login" @verified="onVerified">
  <template #brand>
    <img src="/brand/logo.svg" alt="Your company" style="height: 24px; width: auto; max-width: 96px" />
  </template>
</KestrelCaptcha>
```

Use `title` to change the verification heading. Countdown, refresh and instructions remain available. The host owns the slot content and image URL. The server's `theme` setting selects the challenge artwork independently. Changing branding preserves the active challenge and ticket.

## How styles are delivered

Import the stylesheet once, after or before your own reset — but load your
overrides after it:

```ts
import '@hzaeonai/kestrel-vue3/style.css';
```

- All rules are scoped under `.kestrel-captcha`; the CSS does not style elements
  outside the component subtree. `@keyframes` names are prefixed `kst-`.
- No fonts, images, icons or other assets are fetched. The Aperture K mark is an
  inline SVG in the component. Challenge images are data URLs returned by the
  server.
- The stylesheet is exported separately; it is not injected at runtime. See
  [API.md](API.md) for the package exports.
- Class names and state attributes listed under [Class hooks](#class-hooks) are
  the public styling and testing surface. Everything else is internal markup and
  may change without notice.

## Sizing and structure

There is no `size` prop. Inline mode fills its container up to a maximum width;
the card itself is capped at 420px. Use a wrapper or override the inline root's
`max-width` if you need another size.

| Part | Size / behaviour |
|---|---|
| Inline root `.kestrel-captcha--inline` | `width: 100%`, `max-width: 420px`; block-level. |
| Card `.k-card` | `width: 100%`, `max-width: 420px`, padding `16px 18px 12px`, 1px border, `--kst-card-radius` (14px) and `--kst-shadow`. |
| Header `.k-head` | Minimum height 36px, 12px bottom margin and bottom hairline. The brand lockup uses a 28px Aperture K; the secondary title is 15px / 600. |
| Icon buttons `.k-icon-btn` | 36×36px; refresh and modal close buttons. |
| Prompt `.k-prompt` | 15.5px / 600, above the canvas. |
| Canvas `.k-canvas` | 100% width, aspect ratio supplied by the server's `canvas.width / canvas.height` (360×240 logical in the shipped recipes), 1px border, `--kst-canvas-radius` (10px). |
| Slider track `.k-slider-track` | 48px tall rail; handle 48×40px. The handle travel is `trackWidth − 48px`. |
| Number pad `.k-number-pad` | 4-column grid, 8px gap; keys at least 46px tall (44px at ≤380px viewport width). |
| Modal root `.kestrel-captcha--modal` | Fixed, full viewport, centered, `padding: 24px 16px`, backdrop `rgba(16, 24, 40, 0.58)`, `z-index: 2147483000`, body scroll locked while open. Card gets a deeper shadow. |
| Footer `.k-foot` | Top hairline, 12px top margin/padding, 11.5px muted hint text. The brand chip is hidden below 380px width. |
| Responsive breakpoints | ≤380px tightens card padding and type, hides `.k-foot__brand`, reduces keypad gap; `max-height: 600px` top-aligns the modal. |

To change a non-tokenized value such as the inline width or modal stacking
order, override the public class in your own CSS loaded after the SDK stylesheet:

```css
.captcha-zone .kestrel-captcha--inline {
  max-width: 460px;
}

.kestrel-captcha--modal {
  z-index: 3000;
}
```

If you raise the modal stacking order, make sure it still sits above your own
dialogs as intended. Do not reduce the slider handle's hit area below 40px.

## Design tokens

Tokens are declared on `.kestrel-captcha`; the
`.kestrel-captcha[data-appearance='dark']` rule overrides them for
`appearance="dark"`. Override tokens on the root element (for example
`.captcha-zone .kestrel-captcha { ... }`), not on a distant ancestor: custom
properties on a parent are inherited, but the root's own declarations win over
inherited values.

### Surfaces and text

| Token | Light default | Dark value | Purpose |
|---|---|---|---|
| `--kst-paper` | `#f6f7f9` | `#0c111d` | Page-like brand alias (legacy) |
| `--kst-card-bg` | `#ffffff` | `#101828` | Card and modal surface |
| `--kst-surface` | `#f9fafb` | `#182230` | Subtle chips and pill backgrounds |
| `--kst-surface-2` | `#f2f4f7` | `#243041` | Secondary surfaces and skeleton base |
| `--kst-rail` | `#f2f4f7` | `#1d2939` | Slider rail |
| `--kst-icon-hover` | `#f2f4f7` | `rgba(255, 255, 255, 0.08)` | Icon button hover |
| `--kst-border` | `#e4e7ec` | `#1d2939` | Hairlines and card borders |
| `--kst-border-strong` | `#d0d5dd` | `#344054` | Stronger borders |
| `--kst-text` | `#101828` | `#f2f4f7` | Primary text |
| `--kst-text-2` | `#475467` | `#cbd5e1` | Secondary text |
| `--kst-text-3` | `#667085` | `#98a2b3` | Muted hints and footer |
| `--kst-text-placeholder` | `#98a2b3` | `#667085` | Placeholder/disabled text |

### Brand, action and focus

| Token | Light default | Dark value | Purpose |
|---|---|---|---|
| `--kst-primary-bg` | `#2563eb` | `#2e90fa` | Primary button and active number key |
| `--kst-primary-hover-bg` | `#1d4ed8` | `#1570ef` | Primary hover |
| `--kst-primary-active-bg` | `#1e40af` | `#175cd3` | Primary pressed |
| `--kst-primary-fg` | `#ffffff` | `#ffffff` | Text/icon on primary |
| `--kst-primary-soft` | `#eff4ff` | `rgba(46, 144, 250, 0.14)` | Soft action backgrounds and key hover |
| `--kst-primary-border` | `#bfd0ff` | `#175cd3` | Soft action borders |
| `--kst-focus` | `#2563eb` | `#84adff` | Focus outline |
| `--kst-focus-ring` | `0 0 0 4px rgba(37, 99, 235, 0.16)` | `0 0 0 4px rgba(46, 144, 250, 0.24)` | Focus halo |
| `--kst-ink` | `#101828` | `#f2f4f7` | Legacy alias |
| `--kst-cobalt` | `#2563eb` | `#60a5fa` | Slider fill and other legacy accent uses |
| `--kst-cobalt-strong` | `#1d4ed8` | `#93c5fd` | Legacy strong accent |
| `--kst-signal` | `#dc6803` | `#fec84b` | Legacy warning accent |
| `--kst-ion` | `#93c5fd` | `#93c5fd` | Legacy light-blue accent |

### Status

| Token | Light default | Dark value | Purpose |
|---|---|---|---|
| `--kst-success` | `#079455` | `#75e0a7` | Success icon/text |
| `--kst-success-bg` | `#ecfdf3` | `#053321` | Success surface |
| `--kst-success-border` | `#abefc6` | `#085d3a` | Success border |
| `--kst-warning` | `#dc6803` | `#fec84b` | Countdown warning |
| `--kst-warning-bg` | `#fffaeb` | `#2e2008` | Countdown warning background |
| `--kst-warning-border` | `#fedf89` | `#93370d` | Countdown warning border |
| `--kst-danger` | `#d92d20` | `#fda29b` | Error and critical countdown |
| `--kst-danger-bg` | `#fef3f2` | `#2c1516` | Error panel surface |
| `--kst-danger-border` | `#fecdca` | `#912018` | Error borders and alert outline |

### Canvas, overlay and interaction controls

| Token | Light default | Dark value | Purpose |
|---|---|---|---|
| `--kst-canvas-bg` | `#f2f4f7` | `#0c111d` | Canvas placeholder background |
| `--kst-canvas-border` | `#e4e7ec` | `#1d2939` | Canvas border |
| `--kst-overlay-bg` | `rgba(255, 255, 255, 0.97)` | `rgba(16, 24, 40, 0.96)` | Busy/error overlay backdrop |
| `--kst-handle-bg` | `#ffffff` | `#ffffff` | Slider handle fill |
| `--kst-handle-fg` | `#2563eb` | `#1d4ed8` | Slider handle arrows |
| `--kst-handle-border` | `#2563eb` | `#84adff` | Slider handle border |
| `--kst-handle-hover-bg` | `#eff4ff` | `#eff4ff` | Slider handle hover fill |
| `--kst-handle-active-bg` | `#2563eb` | `#2e90fa` | Slider handle while dragging |
| `--kst-handle-active-fg` | `#ffffff` | `#ffffff` | Slider handle arrows while dragging |
| `--kst-marker-bg` | `#2563eb` | `#2e90fa` | Click/sequence/pair markers and keyboard target |
| `--kst-marker-fg` | `#ffffff` | `#ffffff` | Marker numbers |

### Shape, shadow and typography

| Token | Light default | Dark value | Purpose |
|---|---|---|---|
| `--kst-shadow` | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)` | `0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.35)` | Card shadow |
| `--kst-card-radius` | `14px` | `14px` | Card corner radius |
| `--kst-canvas-radius` | `10px` | `10px` | Canvas and overlay corner radius |
| `--kst-control-radius` | `10px` | `10px` | Buttons, rail and keypad controls |
| `--kst-font` | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | same | Component font stack |
| `--kst-font-mono` | `'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | same | Monospace stack |

Fonts are never bundled or downloaded. The stack uses Geist and Kestrel Sans SC
only if your page already provides them; otherwise it falls back through the
system fonts to sans-serif. To use your own font, load it through your
application and override `--kst-font` (and optionally `--kst-font-mono`).

### A coherent brand override

Changing only `--kst-primary-bg` leaves other blue accents (slider fill, handle,
markers) unchanged, because some rules still read legacy aliases. Override the
matching group instead. This example uses a teal brand for both appearances and
keeps white text on the primary buttons:

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-primary-soft: #f0fdfa;
  --kst-primary-border: #99f6e4;
  --kst-cobalt: #0f766e;
  --kst-cobalt-strong: #115e59;
  --kst-focus: #0f766e;
  --kst-focus-ring: 0 0 0 4px rgba(15, 118, 110, 0.16);
  --kst-handle-fg: #0f766e;
  --kst-handle-border: #0f766e;
  --kst-handle-active-bg: #0f766e;
  --kst-marker-bg: #0f766e;
  --kst-card-radius: 16px;
}

.captcha-zone .kestrel-captcha[data-appearance='dark'] {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-primary-soft: rgba(20, 184, 166, 0.16);
  --kst-primary-border: #0f766e;
  --kst-cobalt: #2dd4bf;
  --kst-cobalt-strong: #5eead4;
  --kst-focus: #5eead4;
  --kst-focus-ring: 0 0 0 4px rgba(45, 212, 191, 0.24);
  --kst-handle-fg: #0f766e;
  --kst-handle-border: #2dd4bf;
  --kst-handle-active-bg: #0f766e;
  --kst-marker-bg: #0f766e;
}
```

Specificity note: `.captcha-zone .kestrel-captcha` and the built-in
`.kestrel-captcha[data-appearance='dark']` have the same specificity. If your
CSS loads after the SDK stylesheet, your light overrides would also replace dark
values. Include a separate dark rule, as above, or scope the light overrides to
`.kestrel-captcha[data-appearance='light']`. Prefer a wrapper selector and avoid
`!important`.

## Dark appearance

Set `appearance="dark"` (the root then has `data-appearance="dark"`). The dark
token set is applied automatically; structure, sizes and behaviour do not
change. The server's challenge images are not recolored — they are rendered in
the theme chosen by the `theme` prop.

The SDK does not auto-detect the operating-system preference. Bind it yourself
if that is what you want:

```ts
import { onBeforeUnmount, onMounted, ref } from 'vue';

type Appearance = 'light' | 'dark';
const appearance = ref<Appearance>('light');
let media: MediaQueryList | undefined;

function sync() {
  appearance.value = media?.matches ? 'dark' : 'light';
}

onMounted(() => {
  media = window.matchMedia('(prefers-color-scheme: dark)');
  sync();
  media.addEventListener('change', sync);
});

onBeforeUnmount(() => {
  media?.removeEventListener('change', sync);
});
```

Pass `:appearance="appearance"` to the component. Using `onMounted` keeps this
SSR-safe. If you support both appearances and override tokens, provide dark
overrides as shown above.

## Reduced motion

The stylesheet includes:

```css
@media (prefers-reduced-motion: reduce) {
  .kestrel-captcha,
  .kestrel-captcha *,
  .kestrel-captcha *::before,
  .kestrel-captcha *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
```

This collapses the skeleton shimmer, spinner, fade-in/pop animations, ripple
effects and control transitions. There is no JavaScript switch and no prop; the
browser preference is enough. Avoid re-enabling animations or transitions in
host CSS for `.kestrel-captcha` descendants.

## Class hooks

Treat the selectors below as the public styling and testing surface. Everything
else (for example `.k-head__brand` or `.k-head__actions`) is implementation
detail unless listed.

```text
.kestrel-captcha, .k-card, .k-head, .k-title, .k-countdown(.is-warning/.is-danger),
.k-icon-btn, .k-close, .k-loading, .k-skeleton, .k-skeleton__canvas, .k-skeleton__line, .k-spinner,
.k-idle, .k-idle__mark, .k-idle__hint, .k-start,
.k-stage, .k-prompt, .k-canvas, .k-canvas__bg,
.k-slide, .k-canvas--slide, .k-slide__piece, .k-slider-track, .k-slider-railwrap, .k-slider-rail,
.k-slider-fill, .k-slider-handle(.is-dragging),
.k-canvas--click, .k-canvas--sequence, .k-canvas--pair, .k-key-target, .k-marker(.k-marker--click/--seq/--pair),
.k-marker__ring, .k-marker__dot, .k-marker__seq,
.k-rotate, .k-canvas--rotate, .k-rotate__ring, .k-rotate-bar, .k-rotate-readout,
.k-sequence, .k-pair, .k-seq-bar, .k-pair-bar, .k-seq-progress, .k-pair-progress, .k-clear-btn,
.k-number, .k-canvas--number, .k-number-pad, .k-number-key[data-value],
.k-overlay(.k-overlay--busy/.k-overlay--shake), .k-overlay__icon, .k-overlay__title, .k-overlay__message, .k-overlay__auto,
.k-error-panel, .k-state-icon--error, .k-error-title, .k-error-message, .k-retry,
.k-success, .k-success__badge, .k-success__title, .k-success__hint,
.k-btn, .k-btn--primary, .k-btn--ghost, .k-foot, .k-foot__hint, .k-foot__brand, .k-sr-only
```

State hooks on the root:

| Hook | Values |
|---|---|
| `.kestrel-captcha--inline` / `.kestrel-captcha--modal` | Mode |
| `.kestrel-captcha--idle` … `--blocked` | Mirrors `data-state` |
| `data-state` | `idle`, `loading`, `ready`, `verifying`, `success`, `error`, `blocked` |
| `data-kestrel-ready` | `"true"` only when interactive, otherwise `"false"` |
| `data-locale` | `zh-CN` or `en-US` |
| `data-mode` | `inline` or `modal` |
| `data-appearance` | `light` or `dark` |
| `data-interaction` | `slide`, `click`, `sequence-click`, `rotate`, `pair-click`, `number` |
| `data-challenge-type` | `SLIDER`, `ICON_PICK`, `SOLID_PICK`, `ROTATE`, `ICON_PAIR`, `SHAPE_COUNT` |

`.k-card` also receives `data-state`, `data-kestrel-ready` and `data-locale`;
`.k-canvas--rotate` also gets `is-locked` and `is-dragging`;
`.k-slider-handle` gets `is-dragging`; the countdown pill gets `is-warning` at 10
seconds or fewer and `is-danger` at 5 seconds or fewer. The canvas class for
single click and sequence is shared: use `data-interaction` on the root or
`.k-canvas--sequence` to distinguish the ordered variant.

A typical state-specific hook:

```css
.captcha-zone .kestrel-captcha[data-state='ready'] .k-card {
  box-shadow: 0 8px 24px rgba(37, 99, 235, 0.12);
}
```

Avoid targeting generated ids (`kst-title-*`, hint ids) — they differ per
instance. To widen the inline card or adjust modal layering, override
`.kestrel-captcha--inline` / `.kestrel-captcha--modal` directly, as shown under
[Sizing and structure](#sizing-and-structure).

## Related documents

- [API.md](API.md) — props, events, exposed methods and DOM state contract.
- [INTEGRATION.md](INTEGRATION.md) — setup, modal mode, locale and SSR.
- [FAQ.md](FAQ.md) — troubleshooting styles and loading problems.
- [PROTOCOL.md](PROTOCOL.md) — server themes (`theme` prop) and image payloads.
