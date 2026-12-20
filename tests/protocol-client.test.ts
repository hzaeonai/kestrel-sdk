import { describe, expect, it } from 'vitest';
import { buildApiUrl, normalizeApiBase } from '../src/client';
import { getErrorMessage, getCopy } from '../src/i18n';
import {
  ANSWER_KINDS,
  CHALLENGE_TYPES,
  INTERACTION_KINDS,
  MAX_IMAGE_DATA_URL_LENGTH,
  isAnswerKind,
  isCaptchaAnswer,
  isChallengeType,
  isInteractionKind,
  parseImageDataUrl,
  parseChallengeResponse,
  parseVerifyResponse,
  serializeAnswer,
} from '../src/protocol';
import type { CaptchaAnswer, VerifyRequest } from '../src/types';

const validChallenge = {
  apiVersion: '1.0',
  decision: 'CHALLENGE',
  protocolVersion: '1',
  challengeId: 'ch_1',
  type: 'SLIDER',
  theme: 'aurora-glass',
  prompt: { key: 'slide', params: {}, text: '拖动滑块完成拼图' },
  interaction: 'slide',
  canvas: { width: 360, height: 240 },
  images: { background: 'data:image/jpeg;base64,AA==', piece: 'data:image/png;base64,AA==' },
  params: { pieceTop: 93, pieceWidth: 80, pieceHeight: 80, maxSlide: 280 },
  expiresIn: 60,
};

const rotateChallenge = {
  ...validChallenge,
  challengeId: 'ch_rotate',
  type: 'ROTATE',
  prompt: { key: 'rotate.align', params: {}, text: '旋转内圈使图案与背景对齐' },
  interaction: 'rotate',
  images: { background: 'data:image/jpeg;base64,AA==', inner: 'data:image/png;base64,AA==' },
  params: { diameter: 160 },
};

const pairChallenge = {
  ...validChallenge,
  challengeId: 'ch_pair',
  type: 'ICON_PAIR',
  prompt: { key: 'pair.match', params: {}, text: '点击两个完全相同的图形' },
  interaction: 'pair-click',
  images: { background: 'data:image/jpeg;base64,AA==' },
  params: {},
};

const countChallenge = {
  ...validChallenge,
  challengeId: 'ch_count',
  type: 'SHAPE_COUNT',
  prompt: { key: 'count.shapes', params: {}, text: '图中有几个三角形？' },
  interaction: 'number',
  images: { background: 'data:image/jpeg;base64,AA==' },
  params: { maxValue: 8 },
};

describe('API URL helpers', () => {
  it('normalises trailing slashes and empty bases', () => {
    expect(normalizeApiBase('')).toBe('');
    expect(normalizeApiBase('/')).toBe('');
    expect(normalizeApiBase('/kestrel/')).toBe('/kestrel');
    expect(normalizeApiBase('https://verify.example/kestrel///')).toBe(
      'https://verify.example/kestrel',
    );
    expect(normalizeApiBase(undefined)).toBe('');
  });

  it('builds the protocol endpoints', () => {
    expect(buildApiUrl('', '/v1/challenge')).toBe('/v1/challenge');
    expect(buildApiUrl('/kestrel/', 'v1/verify')).toBe('/kestrel/v1/verify');
    expect(buildApiUrl('https://verify.example/kestrel', '/v1/challenge')).toBe(
      'https://verify.example/kestrel/v1/challenge',
    );
  });
});

describe('protocol parsing', () => {
  it('accepts a valid CHALLENGE payload and strips unknown fields', () => {
    const parsed = parseChallengeResponse({ ...validChallenge, extra: 'ignored' });
    expect(parsed.decision).toBe('CHALLENGE');
    if (parsed.decision === 'CHALLENGE') {
      expect(parsed.challengeId).toBe('ch_1');
      expect(parsed.type).toBe('SLIDER');
      expect(parsed.params?.maxSlide).toBe(280);
      expect('extra' in parsed).toBe(false);
    }
  });

  it('accepts an ALLOW response with a ticket', () => {
    expect(parseChallengeResponse({ decision: 'ALLOW', ticket: 'tk_abc', expiresIn: 120 })).toEqual(
      {
        apiVersion: '1.0',
        decision: 'ALLOW',
        ticket: 'tk_abc',
        expiresIn: 120,
      },
    );
  });

  it('rejects malformed challenge payloads with KESTREL_BAD_RESPONSE', () => {
    expect(() => parseChallengeResponse({ decision: 'CHALLENGE' })).toThrowError(
      expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE', transport: true }),
    );
    expect(() =>
      parseChallengeResponse({ ...validChallenge, images: { background: '' } }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
    expect(() =>
      parseChallengeResponse({
        ...validChallenge,
        params: { pieceTop: 93, pieceWidth: 80, pieceHeight: 80, maxSlide: 0 },
      }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
  });

  it('validates verification success responses', () => {
    expect(parseVerifyResponse({ result: 'PASS', ticket: 'tk_1', expiresIn: 120 })).toEqual({
      apiVersion: '1.0',
      result: 'PASS',
      ticket: 'tk_1',
      expiresIn: 120,
    });
    expect(() => parseVerifyResponse({ result: 'FAIL' })).toThrowError(
      expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }),
    );
  });

  it('accepts ROTATE, ICON_PAIR and SHAPE_COUNT challenges', () => {
    const rotate = parseChallengeResponse(rotateChallenge);
    expect(rotate.decision).toBe('CHALLENGE');
    if (rotate.decision === 'CHALLENGE') {
      expect(rotate.type).toBe('ROTATE');
      expect(rotate.interaction).toBe('rotate');
      expect(rotate.images.inner).toBe('data:image/png;base64,AA==');
      expect(rotate.params?.diameter).toBe(160);
    }

    const pair = parseChallengeResponse({ ...pairChallenge, params: { maxClicks: 9 } });
    if (pair.decision === 'CHALLENGE') {
      expect(pair.type).toBe('ICON_PAIR');
      expect(pair.interaction).toBe('pair-click');
      // A pair is always two picks; a stray maxClicks is normalised or ignored.
      expect(pair.params?.maxClicks).toBe(2);
    }

    const count = parseChallengeResponse(countChallenge);
    if (count.decision === 'CHALLENGE') {
      expect(count.type).toBe('SHAPE_COUNT');
      expect(count.interaction).toBe('number');
      expect(count.params?.maxValue).toBe(8);
    }
  });

  it('accepts extra params fields and normalises maxValue / pair bounds', () => {
    const rotate = parseChallengeResponse({
      ...rotateChallenge,
      params: { diameter: 160, decorativeTicks: 24, label: 'clockwise' },
    });
    if (rotate.decision === 'CHALLENGE') {
      expect(rotate.params?.diameter).toBe(160);
      expect('decorativeTicks' in (rotate.params ?? {})).toBe(false);
    }

    const defaults = parseChallengeResponse({ ...countChallenge, params: undefined });
    if (defaults.decision === 'CHALLENGE') expect(defaults.params?.maxValue).toBe(8);

    const clampedHigh = parseChallengeResponse({ ...countChallenge, params: { maxValue: 99 } });
    if (clampedHigh.decision === 'CHALLENGE') expect(clampedHigh.params?.maxValue).toBe(10);

    const clampedLow = parseChallengeResponse({ ...countChallenge, params: { maxValue: 0 } });
    if (clampedLow.decision === 'CHALLENGE') expect(clampedLow.params?.maxValue).toBe(8);

    const fractional = parseChallengeResponse({ ...countChallenge, params: { maxValue: 4.9 } });
    if (fractional.decision === 'CHALLENGE') expect(fractional.params?.maxValue).toBe(4);

    const noPairParams = parseChallengeResponse({ ...pairChallenge, params: undefined });
    if (noPairParams.decision === 'CHALLENGE') expect(noPairParams.params?.maxClicks).toBe(2);
  });

  it('accepts the full diameter range and rejects rotation payloads without a valid disc', () => {
    for (const diameter of [80, 160, 280]) {
      expect(() =>
        parseChallengeResponse({ ...rotateChallenge, params: { diameter } }),
      ).not.toThrow();
    }

    expect(() => parseChallengeResponse({ ...rotateChallenge, params: {} })).toThrowError(
      expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }),
    );
    for (const diameter of [79, 281, 0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        parseChallengeResponse({ ...rotateChallenge, params: { diameter } }),
      ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
    }
    expect(() =>
      parseChallengeResponse({ ...rotateChallenge, params: { diameter: '160' } }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
    expect(() =>
      parseChallengeResponse({
        ...rotateChallenge,
        images: { background: 'data:image/jpeg;base64,AA==' },
      }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
    expect(() =>
      parseChallengeResponse({
        ...rotateChallenge,
        images: { background: 'data:image/jpeg;base64,AA==', inner: '  ' },
      }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
  });

  it('rejects unknown types/interactions and mismatched new type contracts', () => {
    const bad = expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE', transport: true });

    expect(() => parseChallengeResponse({ ...validChallenge, type: 'DRAG_SORT' })).toThrowError(
      bad,
    );
    expect(() => parseChallengeResponse({ ...validChallenge, interaction: 'drag' })).toThrowError(
      bad,
    );
    expect(() => parseChallengeResponse({ ...rotateChallenge, interaction: 'click' })).toThrowError(
      bad,
    );
    expect(() => parseChallengeResponse({ ...pairChallenge, interaction: 'click' })).toThrowError(
      bad,
    );
    expect(() => parseChallengeResponse({ ...countChallenge, interaction: 'slide' })).toThrowError(
      bad,
    );
    expect(() => parseChallengeResponse({ ...validChallenge, type: 'ROTATE' })).toThrowError(bad);
    expect(() =>
      parseChallengeResponse({
        ...validChallenge,
        type: 'ICON_PICK',
        interaction: 'pair-click',
        images: { background: 'data:image/jpeg;base64,AA==' },
      }),
    ).toThrowError(bad);
    expect(() => parseChallengeResponse({ ...validChallenge, type: 'SHAPE_COUNT' })).toThrowError(
      bad,
    );
  });

  it('rejects pair and number payloads without a background image', () => {
    expect(() => parseChallengeResponse({ ...pairChallenge, images: {} })).toThrowError(
      expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }),
    );
    expect(() =>
      parseChallengeResponse({ ...countChallenge, images: { background: '' } }),
    ).toThrowError(expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE' }));
  });
});

describe('challenge image URL allowlist', () => {
  const PNG = 'data:image/png;base64,AA==';
  const JPEG = 'data:image/jpeg;base64,AA==';
  const WEBP = 'data:image/webp;base64,AA==';
  // The server renders a 720x480 JPEG background and transparent PNG assets;
  // a 300k-character URL is a realistic upper bound well below the 2M cap.
  const REALISTIC_PAYLOAD = 'A'.repeat(300_000);

  it('accepts only PNG/JPEG/WebP base64 data URLs and normalises jpg to jpeg', () => {
    expect(parseImageDataUrl(PNG)).toBe(PNG);
    expect(parseImageDataUrl(JPEG)).toBe(JPEG);
    expect(parseImageDataUrl(WEBP)).toBe(WEBP);
    expect(parseImageDataUrl(`data:image/jpg;base64,AA==`)).toBe('data:image/jpeg;base64,AA==');
    expect(parseImageDataUrl(`${JPEG.slice(0, JPEG.indexOf(',') + 1)}${REALISTIC_PAYLOAD}`)).toBe(
      `${JPEG.slice(0, JPEG.indexOf(',') + 1)}${REALISTIC_PAYLOAD}`,
    );
  });

  it('rejects remote, scriptable, non-raster and malformed image URLs', () => {
    const rejected: unknown[] = [
      undefined,
      null,
      42,
      '',
      '   ',
      'https://attacker.example/pixel.png',
      'http://attacker.example/pixel.png',
      '//attacker.example/pixel.png',
      '/static/pixel.png',
      'javascript:alert(document.domain)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/gif;base64,AA==',
      'DATA:IMAGE/PNG;BASE64,AA==',
      'data:image/png;base64,',
      'data:image/png;base64,AAA',
      'data:image/png;base64,A===',
      'data:image/png;base64,!!!!',
      'data:image/png;base64,AA=A',
      'data:image/png;base64,AB==',
      'data:image/png;base64,AAB=',
      'data:image/png;base64,AA==\n',
      'data:image/png;base64,AA ==',
      'data:image/png;base64,AA==\u0000',
      ' data:image/png;base64,AA==',
      `${PNG}extra`,
      `data:image/png;base64,${'A'.repeat(MAX_IMAGE_DATA_URL_LENGTH)}`,
    ];
    for (const value of rejected) {
      expect(parseImageDataUrl(value), String(value).slice(0, 48)).toBeUndefined();
    }
  });

  it('enforces the per-URL length cap without rejecting realistic server images', () => {
    expect(MAX_IMAGE_DATA_URL_LENGTH).toBe(2_000_000);
    // Largest valid Base64 payload that fits under the total URL length cap.
    const prefix = 'data:image/png;base64,';
    const maxPayloadLength = Math.floor((MAX_IMAGE_DATA_URL_LENGTH - prefix.length) / 4) * 4;
    const atCap = `${prefix}${'A'.repeat(maxPayloadLength)}`;
    expect(atCap.length).toBeLessThanOrEqual(MAX_IMAGE_DATA_URL_LENGTH);
    expect(parseImageDataUrl(atCap)).toBe(atCap);
    const overCap = `${atCap}AAAA`;
    expect(overCap.length).toBeGreaterThan(MAX_IMAGE_DATA_URL_LENGTH);
    expect(parseImageDataUrl(overCap)).toBeUndefined();
  });

  it('applies the same validation to background, piece and inner images', () => {
    const bad = 'javascript:alert(1)';
    const badResponse = expect.objectContaining({ code: 'KESTREL_BAD_RESPONSE', transport: true });

    // Every image slot rejects a non-allowlisted URL without echoing it.
    const cases = [
      { ...validChallenge, images: { background: bad, piece: PNG } },
      { ...validChallenge, images: { background: JPEG, piece: bad } },
      { ...validChallenge, images: { background: JPEG, inner: bad } },
      { ...validChallenge, images: { background: 'data:image/svg+xml;base64,PHN2Zz4=' } },
      { ...validChallenge, images: { background: JPEG, piece: '  ' } },
      { ...validChallenge, images: { background: JPEG, piece: '' } },
      { ...validChallenge, images: { background: JPEG, inner: 'https://evil.example/a.png' } },
      { ...validChallenge, images: { background: JPEG, piece: 7 } },
      {
        ...validChallenge,
        images: { background: `data:image/png;base64,${'A'.repeat(MAX_IMAGE_DATA_URL_LENGTH)}` },
      },
    ];
    for (const payload of cases) {
      let caught: unknown;
      try {
        parseChallengeResponse(payload);
      } catch (error) {
        caught = error;
      }
      expect(caught).toMatchObject(badResponse);
      expect(String((caught as Error).message)).not.toContain(bad);
      expect(String((caught as Error).message)).not.toContain('evil.example');
    }

    // Valid canonical URLs are returned for every slot, normalising jpg.
    const parsed = parseChallengeResponse({
      ...validChallenge,
      images: { background: JPEG, piece: PNG, inner: 'data:image/jpg;base64,AA==' },
    });
    if (parsed.decision === 'CHALLENGE') {
      expect(parsed.images).toEqual({
        background: JPEG,
        piece: PNG,
        inner: JPEG,
      });
    }
    // Optional piece/inner may be absent; rotate still requires its inner image.
    expect(() =>
      parseChallengeResponse({ ...validChallenge, images: { background: WEBP } }),
    ).toThrowError(badResponse);
    expect(() =>
      parseChallengeResponse({
        ...rotateChallenge,
        images: { background: JPEG, inner: WEBP },
      }),
    ).not.toThrow();
  });
});

describe('challenge type registries', () => {
  it('exposes all six challenge types and six interaction kinds', () => {
    expect(CHALLENGE_TYPES).toEqual([
      'SLIDER',
      'ICON_PICK',
      'SOLID_PICK',
      'ROTATE',
      'ICON_PAIR',
      'SHAPE_COUNT',
    ]);
    expect(INTERACTION_KINDS).toEqual([
      'slide',
      'click',
      'sequence-click',
      'rotate',
      'pair-click',
      'number',
    ]);
    for (const type of CHALLENGE_TYPES) expect(isChallengeType(type)).toBe(true);
    for (const interaction of INTERACTION_KINDS) expect(isInteractionKind(interaction)).toBe(true);
    expect(isChallengeType('rotate')).toBe(false);
    expect(isInteractionKind('ROTATE')).toBe(false);
    expect(isChallengeType(undefined)).toBe(false);
    expect(isInteractionKind(null)).toBe(false);
  });
});

describe('answers and serialisation', () => {
  const answers: CaptchaAnswer[] = [
    { kind: 'slide', x: 6420 },
    { kind: 'click', points: [{ x: 100, y: 200 }] },
    {
      kind: 'click',
      points: [
        { x: 100, y: 200 },
        { x: 9000, y: 8000 },
      ],
    },
    {
      kind: 'sequence-click',
      points: [
        { x: 100, y: 200 },
        { x: 9000, y: 8000 },
        { x: 5000, y: 5000 },
      ],
    },
    { kind: 'rotate', angle: 127 },
    { kind: 'number', value: 7 },
  ];

  it('lists and validates every answer kind', () => {
    expect(ANSWER_KINDS).toEqual(['slide', 'click', 'sequence-click', 'rotate', 'number']);
    for (const kind of ANSWER_KINDS) expect(isAnswerKind(kind)).toBe(true);
    expect(isAnswerKind('drag')).toBe(false);
    for (const answer of answers) expect(isCaptchaAnswer(answer)).toBe(true);
  });

  it('serialises new answers as detached plain JSON objects', () => {
    for (const answer of answers) {
      const serialized = serializeAnswer(answer);
      expect(serialized).toEqual(answer);
      expect(serialized).not.toBe(answer);
      expect(JSON.parse(JSON.stringify(serialized))).toEqual(answer);
      if (serialized.kind === 'click' && answer.kind === 'click') {
        expect(serialized.points).not.toBe(answer.points);
      }
      if (serialized.kind === 'sequence-click' && answer.kind === 'sequence-click') {
        expect(serialized.points[0]).not.toBe(answer.points[0]);
      }
    }
  });

  it('keeps verify requests with rotate / number answers JSON serialisable', () => {
    const telemetry = {
      schema: 'track.v1' as const,
      durationMs: 0,
      pointer: [],
      clicks: [],
      signals: { webdriver: false, language: 'zh-CN', timezone: 'Asia/Shanghai' },
      locale: 'zh-CN',
    };
    const rotate: VerifyRequest = {
      apiVersion: '1.0',
      challengeId: 'ch_rotate',
      answer: { kind: 'rotate', angle: 90 },
      telemetry,
    };
    const number: VerifyRequest = {
      apiVersion: '1.0',
      challengeId: 'ch_count',
      answer: { kind: 'number', value: 6 },
      telemetry,
    };
    expect(JSON.parse(JSON.stringify(rotate)).answer).toEqual({ kind: 'rotate', angle: 90 });
    expect(JSON.parse(JSON.stringify(number)).answer).toEqual({ kind: 'number', value: 6 });
  });

  it('rejects malformed answers with a non-transport KESTREL_BAD_REQUEST', () => {
    const invalid: unknown[] = [
      null,
      { kind: 'slide', x: 10001 },
      { kind: 'slide', x: -1 },
      { kind: 'click', points: [] },
      {
        kind: 'click',
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
          { x: 5, y: 6 },
        ],
      },
      { kind: 'click', points: [{ x: '1', y: 2 }] },
      { kind: 'sequence-click', points: [] },
      { kind: 'rotate', angle: 360 },
      { kind: 'rotate', angle: -1 },
      { kind: 'rotate', angle: 45.5 },
      { kind: 'number', value: 0 },
      { kind: 'number', value: 11 },
      { kind: 'number', value: 2.5 },
      { kind: 'drag', x: 1 },
    ];
    for (const candidate of invalid) {
      expect(isCaptchaAnswer(candidate)).toBe(false);
      expect(() => serializeAnswer(candidate as CaptchaAnswer)).toThrowError(
        expect.objectContaining({ code: 'KESTREL_BAD_REQUEST', transport: false }),
      );
    }
  });
});

describe('localisation', () => {
  it('selects Chinese and English copy by locale', () => {
    expect(getCopy('zh-CN').title).toBe('安全验证');
    expect(getCopy('en-US').title).toBe('Security check');
    expect(getCopy('en-GB').start).toBe('Start verification');
  });

  it('maps known server codes to readable messages', () => {
    expect(getErrorMessage('KESTREL_RATE_LIMITED', 'zh-CN')).toContain('频繁');
    expect(getErrorMessage('KESTREL_RISK_BLOCKED', 'en-US')).toContain('blocked');
    // Unknown codes fall back to localized generic copy; raw server
    // diagnostics are never rendered so a locale cannot leak mixed language.
    expect(getErrorMessage('CUSTOM_CODE', 'en-US', 'Server detail')).toBe(
      'Verification failed. Please try again.',
    );
    expect(getErrorMessage('CUSTOM_CODE', 'zh-CN', 'Server detail')).toBe('验证失败，请重试。');
    expect(getErrorMessage('CUSTOM_CODE', 'zh-CN')).toBe('验证失败，请重试。');
  });

  it('adds rotate / pair / number copy for both locales without dropping legacy keys', () => {
    const zh = getCopy('zh-CN');
    const en = getCopy('en-US');
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const key of [
      'rotateLabel',
      'rotateHint',
      'pairLabel',
      'pairHint',
      'pairProgress',
      'numberLabel',
      'numberHint',
      'numberKeyLabel',
    ] as const) {
      expect(zh[key].length).toBeGreaterThan(0);
      expect(en[key].length).toBeGreaterThan(0);
    }
    expect(zh.rotateHint).toContain('回车键');
    expect(zh.slideHint).toContain('回车键');
    expect(en.slideHint).toContain('Enter');
    expect(en.pairProgress).toContain('{selected}');
    expect(en.numberKeyLabel).toContain('{value}');
    // Legacy keys stay present for hosts that read them.
    for (const key of [
      'slideHint',
      'slideLabel',
      'clickHint',
      'sequenceHint',
      'sequenceProgress',
      'keyboardHint',
      'protectedBy',
    ]) {
      expect(zh[key as keyof typeof zh].length).toBeGreaterThan(0);
      expect(en[key as keyof typeof en].length).toBeGreaterThan(0);
    }
  });
});
