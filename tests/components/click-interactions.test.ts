// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ClickInteraction from '../../src/components/ClickInteraction.vue';
import PairClickInteraction from '../../src/components/PairClickInteraction.vue';
import SequenceClickInteraction from '../../src/components/SequenceClickInteraction.vue';
import {
  fireClick,
  fireKey,
  firePointer,
  flushAsync,
  installDomShims,
  setRect,
} from '../helpers/dom';
import type { ChallengeData } from '../../src/types';
import { makeChallenge } from '../helpers/fixtures';

installDomShims();

const mounted: Array<{ unmount: () => void }> = [];

function track<T extends { unmount: () => void }>(wrapper: T): T {
  mounted.push(wrapper);
  return wrapper;
}

function renderClick(challenge: ChallengeData) {
  return track(mount(ClickInteraction, { props: { challenge, locale: 'en-US' } }));
}

function renderSequence(challenge: ChallengeData) {
  return track(mount(SequenceClickInteraction, { props: { challenge, locale: 'en-US' } }));
}

function renderPair(challenge: ChallengeData) {
  return track(mount(PairClickInteraction, { props: { challenge, locale: 'en-US' } }));
}

afterEach(() => {
  while (mounted.length > 0) mounted.pop()?.unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ClickInteraction (single pick)', () => {
  it('maps pointer coordinates to a marker and submits one point after 180 ms, once', async () => {
    vi.useFakeTimers();
    const w = renderClick(makeChallenge('click'));
    const canvas = w.find('.k-canvas--click').element;
    setRect(canvas, { left: 100, top: 50, width: 400, height: 200 });

    firePointer(canvas, 'pointermove', { clientX: 300, clientY: 150 });
    expect(w.emitted('pointer-sample')).toEqual([[{ x: 0.5, y: 0.5 }]]);

    firePointer(canvas, 'pointerdown', { clientX: 200, clientY: 100 });
    expect(w.emitted('interact')).toHaveLength(1);
    expect(w.emitted('pointer-sample')).toHaveLength(2);

    fireClick(canvas, { clientX: 200, clientY: 100 });
    expect(w.emitted('interact')).toHaveLength(2);
    expect(w.emitted('pointer-sample')).toHaveLength(3);
    expect(w.emitted('click-sample')).toEqual([[{ x: 0.25, y: 0.25, n: 1 }]]);
    await flushAsync();
    expect(w.find('.k-marker--click').exists()).toBe(true);
    expect(w.find('.k-marker--click').attributes('style')).toContain('left: 25%');
    expect(w.find('.k-marker--click').attributes('style')).toContain('top: 25%');
    expect(w.emitted('submit')).toBeUndefined();
    expect(w.find('.k-canvas--click').attributes('aria-disabled')).toBe('true');
    expect(w.find('.k-canvas--click').attributes('tabindex')).toBe('-1');

    // A second pick while the paint delay is pending is ignored.
    fireClick(canvas, { clientX: 300, clientY: 150 });
    expect(w.emitted('click-sample')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(179);
    expect(w.emitted('submit')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(w.emitted('submit')).toEqual([[{ kind: 'click', points: [{ x: 2500, y: 2500 }] }]]);

    fireClick(canvas, { clientX: 300, clientY: 150 });
    await vi.advanceTimersByTimeAsync(300);
    expect(w.emitted('submit')).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('supports arrow-key targeting and Enter/Space confirmation with accessible hints', async () => {
    vi.useFakeTimers();
    const w = renderClick(makeChallenge('click'));
    const canvas = w.find('.k-canvas--click').element;

    const describedBy = w.find('.k-canvas--click').attributes('aria-describedby');
    const hint = w.find(`#${describedBy}`);
    expect(hint.classes()).toContain('k-sr-only');
    expect(hint.text()).toBe('Use the arrow keys to move the target, then press Enter or Space.');

    const right = fireKey(canvas, 'ArrowRight');
    expect(right.defaultPrevented).toBe(true);
    expect(w.emitted('interact')).toHaveLength(1);
    await flushAsync();
    expect(w.find('.k-key-target').exists()).toBe(true);
    expect(w.find('.k-key-target').attributes('style')).toContain('left: 52');

    fireKey(canvas, 'ArrowDown', { shiftKey: true });
    expect(w.emitted('interact')).toHaveLength(2);
    await flushAsync();
    expect(w.find('.k-key-target').attributes('style')).toContain('top: 55');

    const ignored = fireKey(canvas, 'x');
    expect(ignored.defaultPrevented).toBe(false);
    expect(w.emitted('interact')).toHaveLength(2);
    expect(w.emitted('click-sample')).toBeUndefined();

    const enter = fireKey(canvas, 'Enter');
    expect(enter.defaultPrevented).toBe(true);
    const samples = w.emitted('click-sample')![0] as [{ x: number; y: number; n: number }];
    expect(samples[0].n).toBe(1);
    expect(samples[0].x).toBeCloseTo(0.52, 10);
    expect(samples[0].y).toBeCloseTo(0.55, 10);
    await flushAsync();
    expect(w.find('.k-key-target').exists()).toBe(false);
    expect(w.find('.k-marker--click').exists()).toBe(true);

    await vi.advanceTimersByTimeAsync(180);
    expect(w.emitted('submit')).toEqual([[{ kind: 'click', points: [{ x: 5200, y: 5500 }] }]]);
  });

  it('disabling during the paint delay cancels the submit, clears the marker and allows a fresh pick', async () => {
    vi.useFakeTimers();
    const w = renderClick(makeChallenge('click'));
    const canvas = w.find('.k-canvas--click').element;
    setRect(canvas, { left: 0, top: 0, width: 400, height: 200 });

    fireClick(canvas, { clientX: 100, clientY: 100 });
    expect(vi.getTimerCount()).toBe(1);
    await w.setProps({ disabled: true });
    expect(w.find('.k-marker--click').exists()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(w.emitted('submit')).toBeUndefined();

    await w.setProps({ disabled: false });
    fireClick(canvas, { clientX: 300, clientY: 150 });
    await vi.advanceTimersByTimeAsync(180);
    expect(w.emitted('submit')).toEqual([[{ kind: 'click', points: [{ x: 7500, y: 7500 }] }]]);
    // The single-pick click index is always 1, including after a cancelled attempt.
    const samples = w.emitted('click-sample')!;
    expect(samples.map((entry) => (entry[0] as { n: number }).n)).toEqual([1, 1]);
  });

  it('unmounting during the paint delay clears the timer and never emits submit', async () => {
    vi.useFakeTimers();
    const w = renderClick(makeChallenge('click'));
    const canvas = w.find('.k-canvas--click').element;
    fireKey(canvas, 'Enter');
    expect(vi.getTimerCount()).toBe(1);

    w.unmount();
    mounted.pop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(w.emitted('submit')).toBeUndefined();
  });
});

describe('SequenceClickInteraction (ordered picks)', () => {
  it('collects ordered markers, keeps click indices across clear and submits synchronously once', async () => {
    vi.useFakeTimers();
    const w = renderSequence(makeChallenge('sequence-click', { challengeId: 'ch_seq' }));
    const canvas = w.find('.k-canvas--sequence').element;
    setRect(canvas, { left: 0, top: 0, width: 400, height: 200 });

    fireClick(canvas, { clientX: 40, clientY: 40 });
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(1);
    expect(w.find('.k-marker__seq').text()).toBe('1');
    expect(w.find('.k-seq-progress').attributes('aria-live')).toBe('polite');
    expect(w.find('.k-seq-progress').text()).toBe('1 of 3 selected');
    expect(w.emitted('submit')).toBeUndefined();

    fireClick(canvas, { clientX: 200, clientY: 100 });
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(2);
    expect(w.find('.k-seq-progress').text()).toBe('2 of 3 selected');
    expect(w.emitted('submit')).toBeUndefined();

    await w.find('.k-clear-btn').trigger('click');
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(0);
    expect(w.find('.k-seq-progress').text()).toBe('0 of 3 selected');
    expect(w.find('.k-clear-btn').attributes('disabled')).toBeDefined();
    expect(w.emitted('submit')).toBeUndefined();

    fireClick(canvas, { clientX: 80, clientY: 60 });
    fireClick(canvas, { clientX: 120, clientY: 80 });
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(2);
    expect(w.find('.k-seq-progress').text()).toBe('2 of 3 selected');
    expect(w.emitted('submit')).toBeUndefined();

    fireClick(canvas, { clientX: 160, clientY: 100 });
    // Sequence submission is synchronous: the parent can enter `verifying` immediately.
    expect(w.emitted('submit')).toEqual([
      [
        {
          kind: 'sequence-click',
          points: [
            { x: 2000, y: 3000 },
            { x: 3000, y: 4000 },
            { x: 4000, y: 5000 },
          ],
        },
      ],
    ]);
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(3);
    expect(w.findAll('.k-marker__seq').map((marker) => marker.text())).toEqual(['1', '2', '3']);
    const samples = w.emitted('click-sample') as Array<[{ n: number }]>;
    expect(samples.map(([sample]) => sample.n)).toEqual([1, 2, 3, 4, 5]);
    expect(vi.getTimerCount()).toBe(0);

    // Locked after the completing pick: no duplicate markers, telemetry or submit.
    fireClick(canvas, { clientX: 20, clientY: 20 });
    await flushAsync();
    expect(w.emitted('submit')).toHaveLength(1);
    expect(w.emitted('click-sample')).toHaveLength(5);
    expect(w.findAll('.k-marker--seq')).toHaveLength(3);
  });

  it('places ordered markers from the keyboard reticle and submits on the final Enter/Space', async () => {
    const w = renderSequence(makeChallenge('sequence-click', { params: { maxClicks: 2 } }));
    const canvas = w.find('.k-canvas--sequence').element;

    fireKey(canvas, 'ArrowLeft');
    await flushAsync();
    expect(w.find('.k-key-target').exists()).toBe(true);
    fireKey(canvas, 'Enter');
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(1);
    expect(w.find('.k-seq-progress').text()).toBe('1 of 2 selected');

    const second = fireKey(canvas, ' ');
    expect(second.defaultPrevented).toBe(true);
    expect(w.emitted('submit')).toEqual([
      [
        {
          kind: 'sequence-click',
          points: [
            { x: 4800, y: 5000 },
            { x: 4800, y: 5000 },
          ],
        },
      ],
    ]);
    await flushAsync();
    expect(w.findAll('.k-marker--seq')).toHaveLength(2);
    expect(w.find('.k-key-target').exists()).toBe(false);
    const samples = w.emitted('click-sample') as Array<[{ x: number; y: number; n: number }]>;
    expect(samples.map(([sample]) => sample.n)).toEqual([1, 2]);
    expect(samples[0][0].x).toBeCloseTo(0.48, 10);
  });
});

describe('PairClickInteraction (two picks)', () => {
  it('submits exactly two ordered points after 160 ms, once, with the pair visual contract', async () => {
    vi.useFakeTimers();
    // params.maxClicks is ignored: the protocol parser normalizes a pair to 2.
    const challenge = makeChallenge('pair-click', { params: { maxClicks: 3 } });
    expect(challenge.params?.maxClicks).toBe(2);
    const w = renderPair(challenge);
    const canvas = w.find('.k-canvas--pair').element;
    setRect(canvas, { left: 0, top: 0, width: 200, height: 100 });

    const describedBy = w.find('.k-canvas--pair').attributes('aria-describedby');
    const hint = w.find(`#${describedBy}`);
    expect(hint.classes()).toContain('k-sr-only');
    expect(hint.text()).toContain('Select the two identical shapes');
    expect(w.find('.k-pair-progress').attributes('aria-live')).toBe('polite');
    expect(w.find('.k-pair-progress').text()).toBe('0 of 2 selected');
    expect(w.find('.k-clear-btn').exists()).toBe(true);

    fireClick(canvas, { clientX: 20, clientY: 20 });
    await flushAsync();
    expect(w.findAll('.k-marker--pair')).toHaveLength(1);
    expect(w.find('.k-marker__seq').text()).toBe('1');
    expect(w.find('.k-pair-progress').text()).toBe('1 of 2 selected');
    expect(w.emitted('submit')).toBeUndefined();

    fireClick(canvas, { clientX: 60, clientY: 40 });
    await flushAsync();
    expect(w.findAll('.k-marker--pair')).toHaveLength(2);
    expect(w.find('.k-pair-progress').text()).toBe('2 of 2 selected');
    expect(w.find('.k-clear-btn').attributes('disabled')).toBeDefined();
    expect(w.find('.k-canvas--pair').attributes('aria-disabled')).toBe('true');

    // A third pick while pending is ignored.
    fireClick(canvas, { clientX: 100, clientY: 50 });
    expect(w.emitted('click-sample')).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(159);
    expect(w.emitted('submit')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(w.emitted('submit')).toEqual([
      [
        {
          kind: 'click',
          points: [
            { x: 1000, y: 2000 },
            { x: 3000, y: 4000 },
          ],
        },
      ],
    ]);

    fireClick(canvas, { clientX: 100, clientY: 50 });
    await vi.advanceTimersByTimeAsync(300);
    expect(w.emitted('submit')).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clear keeps the telemetry click index and keyboard picks submit two points', async () => {
    vi.useFakeTimers();
    const w = renderPair(makeChallenge('pair-click'));
    const canvas = w.find('.k-canvas--pair').element;
    setRect(canvas, { left: 0, top: 0, width: 200, height: 100 });

    fireClick(canvas, { clientX: 20, clientY: 20 });
    await flushAsync();
    await w.find('.k-clear-btn').trigger('click');
    await flushAsync();
    expect(w.findAll('.k-marker--pair')).toHaveLength(0);
    expect(w.find('.k-pair-progress').text()).toBe('0 of 2 selected');

    fireKey(canvas, 'Enter');
    await flushAsync();
    expect(w.findAll('.k-marker--pair')).toHaveLength(1);
    expect(w.find('.k-pair-progress').text()).toBe('1 of 2 selected');
    fireKey(canvas, 'Enter');
    await flushAsync();
    expect(w.findAll('.k-marker--pair')).toHaveLength(2);
    expect(w.emitted('submit')).toBeUndefined();

    await vi.advanceTimersByTimeAsync(160);
    expect(w.emitted('submit')).toEqual([
      [
        {
          kind: 'click',
          points: [
            { x: 5000, y: 5000 },
            { x: 5000, y: 5000 },
          ],
        },
      ],
    ]);
    const samples = w.emitted('click-sample') as Array<[{ n: number }]>;
    expect(samples.map(([sample]) => sample.n)).toEqual([1, 2, 3]);
  });

  it('unmounting during the 160 ms delay clears the timer and never emits submit', async () => {
    vi.useFakeTimers();
    const w = renderPair(makeChallenge('pair-click'));
    const canvas = w.find('.k-canvas--pair').element;
    setRect(canvas, { left: 0, top: 0, width: 100, height: 100 });
    fireClick(canvas, { clientX: 10, clientY: 10 });
    fireClick(canvas, { clientX: 20, clientY: 20 });
    expect(vi.getTimerCount()).toBe(1);

    w.unmount();
    mounted.pop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(w.emitted('submit')).toBeUndefined();
  });
});
