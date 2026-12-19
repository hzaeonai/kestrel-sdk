/**
 * Localised copy for every user-facing string in the widget.
 *
 * The SDK ships exactly two locales: `zh-CN` (default) and `en-US`. All
 * visible text — titles, buttons, status lines, readouts, countdown, error
 * messages and accessible labels — comes from these dictionaries, so a change
 * of `locale` switches the whole card (and the challenge request) at once.
 */
export type SupportedLocale = 'zh-CN' | 'en-US';

/**
 * Complete copy table for one locale. Every visible string, button label,
 * status, readout and accessible label is read from here — components contain
 * no literal user-facing text. Both locale objects must define the same keys
 * and the same `{placeholder}` tokens; tests enforce the parity.
 */
export interface CaptchaCopy {
  /** Card heading; used when the host does not pass a non-empty `title` prop. */
  title: string;
  start: string;
  startHint: string;
  loading: string;
  verifying: string;
  refresh: string;
  close: string;
  retry: string;
  clear: string;
  successTitle: string;
  /** Success description after an explicit verification pass. */
  successHint: string;
  /** Success description after a seamless `ALLOW` (no challenge was shown). */
  allowSuccessHint: string;
  /** Accessible name of the slide handle (`role="slider"`). */
  slideLabel: string;
  /** Footer instruction shown while a slider challenge is ready. */
  slideHint: string;
  /** Footer instruction shown while a single/sequence click canvas is ready. */
  clickHint: string;
  /** Footer instruction shown while an ordered click challenge is ready. */
  sequenceHint: string;
  /** Progress pill; placeholders `{selected}` and `{total}` are counts. */
  sequenceProgress: string;
  /** Accessible name of the rotate canvas (`role="slider"`). */
  rotateLabel: string;
  /** Footer/keyboard instruction shown while a rotate challenge is ready. */
  rotateHint: string;
  /** Live readout and `aria-valuetext`; `{angle}` is clockwise degrees 0..359. */
  rotateAngle: string;
  /** Accessible name of the pair canvas. */
  pairLabel: string;
  /** Footer instruction shown while a pair challenge is ready. */
  pairHint: string;
  /** Progress pill; placeholders `{selected}` and `{total}` (always 2 for pairs). */
  pairProgress: string;
  /** Accessible name of the keypad group and footer fallback text. */
  numberLabel: string;
  /** Footer instruction shown while a number challenge is ready. */
  numberHint: string;
  /** Accessible name of each number key; `{value}` is the key's number. */
  numberKeyLabel: string;
  /** Visible countdown text, e.g. `58 秒` / `58s`. */
  seconds: string;
  /** Accessible label for the countdown pill. */
  timerLabel: string;
  autoRetrying: string;
  protectedBy: string;
  /** Footer brand line; the only place the localised wordmark appears. */
  brand: string;
  /** Screen-reader-only keyboard instructions referenced via `aria-describedby`. */
  keyboardHint: string;
  imageLabelFallback: string;
  errorTitle: string;
  errorRetryHint: string;
  idleHint: string;
  progressLabel: string;
}

/** Chinese dictionary; the default lookups and the source of truth for key parity. */
const ZH: CaptchaCopy = {
  title: '安全验证',
  start: '开始验证',
  startHint: '点击开始，加载一道安全验证题。',
  loading: '正在准备验证…',
  verifying: '正在验证，请稍候…',
  refresh: '刷新验证',
  close: '关闭',
  retry: '重试',
  clear: '清除重选',
  successTitle: '验证通过',
  successHint: '已完成人机验证，可以继续操作。',
  allowSuccessHint: '已通过无感验证，可以继续操作。',
  slideLabel: '拖动滑块完成拼图',
  slideHint: '拖动滑块，或使用方向键微调后按回车键提交',
  clickHint: '点击图中符合题意的位置',
  sequenceHint: '按顺序点击图中符合题意的位置',
  sequenceProgress: '已选择 {selected} / {total}',
  rotateLabel: '旋转内圈，使图案与背景对齐',
  rotateHint: '拖动内圈旋转对齐，或用方向键微调后按回车键提交',
  rotateAngle: '旋转角度 {angle}°',
  pairLabel: '选出两个完全相同的图形',
  pairHint: '依次点击两个完全相同的图形，可清除后重选',
  pairProgress: '已选择 {selected} / {total}',
  numberLabel: '选择正确数字',
  numberHint: '数一数图中有几个图形，选择对应的数字',
  numberKeyLabel: '数字 {value}',
  seconds: '{seconds} 秒',
  timerLabel: '剩余时间 {seconds} 秒',
  autoRetrying: '正在换一题…',
  protectedBy: '由 Kestrel 锐识提供安全验证',
  brand: 'Kestrel 锐识',
  keyboardHint: '使用方向键移动定位点，按回车键或空格键确认。',
  imageLabelFallback: '安全验证题目',
  errorTitle: '验证未完成',
  errorRetryHint: '你可以手动重试，或稍后再试。',
  idleHint: '按风险出题，不按套路设防。',
  progressLabel: '验证进度',
};

/** English dictionary; must mirror every key and placeholder in `ZH`. */
const EN: CaptchaCopy = {
  title: 'Security check',
  start: 'Start verification',
  startHint: 'Start to load a short security challenge.',
  loading: 'Preparing your challenge…',
  verifying: 'Verifying your answer…',
  refresh: 'Refresh challenge',
  close: 'Close',
  retry: 'Try again',
  clear: 'Clear',
  successTitle: 'Verified',
  successHint: "You're verified. You can continue.",
  allowSuccessHint: 'Approved seamlessly. You can continue.',
  slideLabel: 'Slide to complete the puzzle',
    slideHint: 'Drag the slider, or use the arrow keys and Enter.',
  clickHint: 'Click the matching spot in the image',
  sequenceHint: 'Click the matching spots in order',
  sequenceProgress: '{selected} of {total} selected',
  rotateLabel: 'Rotate the inner disc to align it with the background',
    rotateHint: 'Drag the ring, or use the arrow keys and Enter.',
  rotateAngle: 'Rotation angle {angle}°',
  pairLabel: 'Select the two identical shapes',
    pairHint: 'Click both identical shapes; clear to choose again.',
  pairProgress: '{selected} of {total} selected',
  numberLabel: 'Choose the correct number',
    numberHint: 'Count the shapes in the picture and pick the number.',
  numberKeyLabel: 'Number {value}',
  seconds: '{seconds}s',
  timerLabel: 'Time remaining: {seconds}s',
  autoRetrying: 'Loading a new challenge…',
  protectedBy: 'Protected by Kestrel',
  brand: 'Kestrel',
  keyboardHint: 'Use the arrow keys to move the target, then press Enter or Space.',
  imageLabelFallback: 'Security challenge',
  errorTitle: 'Verification not completed',
  errorRetryHint: 'Try again manually, or come back in a moment.',
  idleHint: 'Clear signals. Real humans.',
  progressLabel: 'Verification progress',
};

/**
 * Protocol `KESTREL_*` codes plus `HTTP_<status>` fallbacks → localized copy.
 * Unknown codes use `KESTREL_UNKNOWN`; arbitrary server text is never rendered.
 */
const ZH_ERRORS: Record<string, string> = {
  KESTREL_MISMATCH: '答案不匹配，请再试一次。',
  KESTREL_EXPIRED: '验证已过期，请重新作答。',
  KESTREL_RATE_LIMITED: '请求过于频繁，请稍后再试。',
  KESTREL_RISK_BLOCKED: '当前环境存在风险，验证已被暂时阻止。',
  KESTREL_LICENSE_INVALID: '验证服务授权异常，请联系管理员。',
  KESTREL_BAD_REQUEST: '验证请求无效，请刷新后重试。',
  KESTREL_INTERNAL: '验证服务暂时不可用，请稍后重试。',
  KESTREL_NETWORK_ERROR: '网络连接异常，请检查网络后重试。',
  KESTREL_TIMEOUT: '验证请求超时，请重试。',
  KESTREL_BAD_RESPONSE: '验证服务返回了异常内容，请重试。',
  KESTREL_REQUIRED: '请先完成安全验证。',
  KESTREL_UNKNOWN: '验证失败，请重试。',
  HTTP_400: '验证请求无效，请刷新后重试。',
  HTTP_403: '当前环境存在风险，验证已被暂时阻止。',
  HTTP_429: '请求过于频繁，请稍后再试。',
  HTTP_500: '验证服务暂时不可用，请稍后重试。',
};

/** English counterpart of `ZH_ERRORS`; key sets must stay identical. */
const EN_ERRORS: Record<string, string> = {
  KESTREL_MISMATCH: "That wasn't quite right. Please try again.",
  KESTREL_EXPIRED: 'This challenge has expired. Please try again.',
  KESTREL_RATE_LIMITED: 'Too many attempts. Please wait a moment and try again.',
  KESTREL_RISK_BLOCKED: 'Verification was temporarily blocked for security reasons.',
  KESTREL_LICENSE_INVALID: 'The verification license is invalid. Contact your administrator.',
  KESTREL_BAD_REQUEST: 'The verification request was invalid. Refresh and try again.',
  KESTREL_INTERNAL: 'The verification service is temporarily unavailable. Please try again later.',
  KESTREL_NETWORK_ERROR: 'Network error. Check your connection and try again.',
  KESTREL_TIMEOUT: 'The verification request timed out. Please try again.',
  KESTREL_BAD_RESPONSE: 'The verification service returned an unexpected response. Please try again.',
  KESTREL_REQUIRED: 'Please complete the security check first.',
  KESTREL_UNKNOWN: 'Verification failed. Please try again.',
  HTTP_400: 'The verification request was invalid. Refresh and try again.',
  HTTP_403: 'Verification was temporarily blocked for security reasons.',
  HTTP_429: 'Too many attempts. Please wait a moment and try again.',
  HTTP_500: 'The verification service is temporarily unavailable. Please try again later.',
};

/** Locale used when the prop is missing, empty or not an English tag. */
export const DEFAULT_LOCALE: SupportedLocale = 'zh-CN';

/**
 * Normalise any locale tag to a supported locale.
 *
 * `en`, `en-*` (case-insensitive, `_` accepted) resolve to `en-US`; Chinese
 * tags and anything unknown resolve to `zh-CN`. The Kestrel server uses the
 * same fallback, so the card copy, the request `locale` and the server prompt
 * never disagree.
 */
export function normalizeLocale(locale?: string): SupportedLocale {
  if (typeof locale === 'string') {
    const tag = locale.trim().toLowerCase().replace(/_/g, '-');
    if (tag === 'en' || tag.startsWith('en-')) return 'en-US';
  }
  return DEFAULT_LOCALE;
}

/** True when a locale tag resolves to the Chinese (zh-CN) copy. */
export function isZhLocale(locale?: string): boolean {
  return normalizeLocale(locale) === 'zh-CN';
}

/** Return the complete copy table for a locale (unknown tags fall back to zh-CN). */
export function getCopy(locale?: string): CaptchaCopy {
  return isZhLocale(locale) ? ZH : EN;
}

/** Exposed read-only dictionaries for documentation and dictionary tests. */
export const CAPTCHA_COPY: Readonly<Record<SupportedLocale, Readonly<CaptchaCopy>>> = {
  'zh-CN': ZH,
  'en-US': EN,
};

/**
 * Resolve a user-facing error message in the active locale. Known protocol
 * codes (and HTTP status fallbacks) use vetted localized copy; any other code
 * uses the localized generic message.
 *
 * `serverMessage` is accepted for backwards compatibility but is deliberately
 * never rendered: server diagnostics are not guaranteed to match the active
 * locale, and a Chinese screen must never show English text.
 *
 */
export function getErrorMessage(code: string, locale?: string, serverMessage?: string): string {
  void serverMessage;
  const table = isZhLocale(locale) ? ZH_ERRORS : EN_ERRORS;
  return table[code] ?? table.KESTREL_UNKNOWN;
}

/** Replace `{name}` placeholders in a copy template with the supplied values. */
export function formatCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
