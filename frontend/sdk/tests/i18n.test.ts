import { describe, expect, it } from 'vitest';
import {
  CAPTCHA_COPY,
  DEFAULT_LOCALE,
  formatCopy,
  getCopy,
  getErrorMessage,
  isZhLocale,
  normalizeLocale,
  type CaptchaCopy,
} from '../src/i18n';

const CJK = /[\u3400-\u9fff]/;
const PLACEHOLDER = /\{(\w+)\}/g;

function placeholders(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((match) => match[1]).sort();
}

const KNOWN_ERROR_CODES = [
  'KESTREL_MISMATCH',
  'KESTREL_EXPIRED',
  'KESTREL_RATE_LIMITED',
  'KESTREL_RISK_BLOCKED',
  'KESTREL_LICENSE_INVALID',
  'KESTREL_BAD_REQUEST',
  'KESTREL_INTERNAL',
  'KESTREL_NETWORK_ERROR',
  'KESTREL_TIMEOUT',
  'KESTREL_BAD_RESPONSE',
  'KESTREL_REQUIRED',
  'KESTREL_UNKNOWN',
  'HTTP_400',
  'HTTP_403',
  'HTTP_429',
  'HTTP_500',
];

describe('locale normalisation', () => {
  it('defaults missing, empty and unknown tags to zh-CN', () => {
    expect(DEFAULT_LOCALE).toBe('zh-CN');
    expect(normalizeLocale(undefined)).toBe('zh-CN');
    expect(normalizeLocale('')).toBe('zh-CN');
    expect(normalizeLocale('   ')).toBe('zh-CN');
    expect(normalizeLocale('zh-CN')).toBe('zh-CN');
    expect(normalizeLocale('zh-TW')).toBe('zh-CN');
    expect(normalizeLocale('ZH_cn')).toBe('zh-CN');
    expect(normalizeLocale('fr-FR')).toBe('zh-CN');
    expect(isZhLocale(undefined)).toBe(true);
    expect(isZhLocale('zh-TW')).toBe(true);
    expect(isZhLocale('fr-FR')).toBe(true);
  });

  it('resolves English tags to en-US', () => {
    for (const tag of ['en', 'en-US', 'en-GB', 'en_us', ' EN-us ', 'en-AU']) {
      expect(normalizeLocale(tag)).toBe('en-US');
      expect(isZhLocale(tag)).toBe(false);
    }
  });

  it('selects the matching copy table for every normalised locale', () => {
    expect(getCopy(undefined).title).toBe('安全验证');
    expect(getCopy('zh-CN').title).toBe('安全验证');
    expect(getCopy('en-US').title).toBe('Security check');
    expect(getCopy('en-GB').title).toBe('Security check');
    expect(getCopy('fr-FR').title).toBe('安全验证');
    expect(getCopy('en-US')).toBe(CAPTCHA_COPY['en-US']);
    expect(getCopy('zh-CN')).toBe(CAPTCHA_COPY['zh-CN']);
  });
});

describe('copy dictionary parity and purity', () => {
  const zh = getCopy('zh-CN');
  const en = getCopy('en-US');
  const keys = Object.keys(zh) as Array<keyof CaptchaCopy>;

  it('has identical, non-empty keys in both locales', () => {
    expect(Object.keys(en).sort()).toEqual([...keys].sort());
    expect(Object.keys(CAPTCHA_COPY['zh-CN']).sort()).toEqual(
      Object.keys(CAPTCHA_COPY['en-US']).sort(),
    );
    for (const key of keys) {
      expect(typeof zh[key], `zh.${key}`).toBe('string');
      expect(typeof en[key], `en.${key}`).toBe('string');
      expect(zh[key].trim().length, `zh.${key} is empty`).toBeGreaterThan(0);
      expect(en[key].trim().length, `en.${key} is empty`).toBeGreaterThan(0);
    }
  });

  it('keeps the same {placeholders} in both locales', () => {
    for (const key of keys) {
      expect(placeholders(zh[key]), `placeholders for ${key}`).toEqual(placeholders(en[key]));
    }
  });

  it('writes Chinese copy with no Latin words beyond the Kestrel brand', () => {
    for (const key of keys) {
      const withoutBrand = zh[key].replace(/Kestrel/g, '');
      const withoutPlaceholders = withoutBrand.replace(PLACEHOLDER, '');
      expect(withoutPlaceholders, `zh.${key} leaks Latin text: ${zh[key]}`).not.toMatch(/[A-Za-z]/);
      expect(zh[key], `zh.${key} has no Chinese text`).toMatch(CJK);
    }
  });

  it('writes English copy with no CJK characters and at least one English word', () => {
    for (const key of keys) {
      expect(en[key], `en.${key} leaks CJK: ${en[key]}`).not.toMatch(CJK);
      expect(en[key].replace(PLACEHOLDER, ''), `en.${key} has no Latin text`).toMatch(/[A-Za-z]/);
    }
  });

  it('localises the visible countdown and the footer brand line', () => {
    expect(formatCopy(zh.seconds, { seconds: 58 })).toBe('58 秒');
    expect(formatCopy(en.seconds, { seconds: 58 })).toBe('58s');
    expect(formatCopy(zh.timerLabel, { seconds: 58 })).toBe('剩余时间 58 秒');
    expect(formatCopy(en.timerLabel, { seconds: 58 })).toBe('Time remaining: 58s');
    expect(zh.brand).toBe('Kestrel 锐识');
    expect(en.brand).toBe('Kestrel');
  });

  it('formats progress and readout templates in both languages', () => {
    expect(formatCopy(zh.sequenceProgress, { selected: 1, total: 3 })).toBe('已选择 1 / 3');
    expect(formatCopy(en.sequenceProgress, { selected: 1, total: 3 })).toBe('1 of 3 selected');
    expect(formatCopy(zh.pairProgress, { selected: 2, total: 2 })).toBe('已选择 2 / 2');
    expect(formatCopy(en.pairProgress, { selected: 2, total: 2 })).toBe('2 of 2 selected');
    expect(formatCopy(zh.rotateAngle, { angle: 45 })).toBe('旋转角度 45°');
    expect(formatCopy(en.rotateAngle, { angle: 45 })).toBe('Rotation angle 45°');
    expect(formatCopy(zh.numberKeyLabel, { value: 3 })).toBe('数字 3');
    expect(formatCopy(en.numberKeyLabel, { value: 3 })).toBe('Number 3');
  });
});

describe('localised error messages', () => {
  it('maps every known protocol code to pure copy in the active language', () => {
    for (const code of KNOWN_ERROR_CODES) {
      const zhMessage = getErrorMessage(code, 'zh-CN');
      const enMessage = getErrorMessage(code, 'en-US');
      expect(zhMessage.length, code).toBeGreaterThan(0);
      expect(enMessage.length, code).toBeGreaterThan(0);
      expect(zhMessage, `${code} (zh)`).toMatch(CJK);
      expect(zhMessage.replace(/Kestrel/g, ''), `${code} (zh) leaks Latin`).not.toMatch(/[A-Za-z]/);
      expect(enMessage, `${code} (en) leaks CJK`).not.toMatch(CJK);
      expect(enMessage, `${code} (en) has no Latin`).toMatch(/[A-Za-z]/);
    }
  });

  it('never renders English server diagnostics in Chinese mode for unknown codes', () => {
    const server = 'Challenge blocked by the risk engine.';
    expect(getErrorMessage('KESTREL_SOMETHING_NEW', 'zh-CN', server)).toBe('验证失败，请重试。');
    expect(getErrorMessage('KESTREL_SOMETHING_NEW', 'fr-FR', server)).toBe('验证失败，请重试。');
    expect(getErrorMessage('KESTREL_SOMETHING_NEW', 'en-US', server)).toBe(
      'Verification failed. Please try again.',
    );
    expect(getErrorMessage('', undefined, server)).toBe('验证失败，请重试。');
  });

  it('uses the right table for legacy locale tags', () => {
    expect(getErrorMessage('KESTREL_EXPIRED', 'en-GB')).toBe(
      'This challenge has expired. Please try again.',
    );
    expect(getErrorMessage('KESTREL_EXPIRED', 'zh-TW')).toBe('验证已过期，请重新作答。');
  });
});
