import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HistoryPhoto } from './history-view';
import { AUTOPLAY_DELAY_MS, FRAME_MS, useReplay } from './use-replay';

const photo = (id: string, status: HistoryPhoto['status']): HistoryPhoto => ({
  id,
  url: `/${id}.jpg`,
  takenAt: '2026-12-09T12:00:00.000Z',
  status,
  tone: 'quiet',
  label: '',
});
const photos = [photo('a', 'symptom'), photo('b', 'symptom'), photo('c', 'healthy'), photo('d', 'healthy')];

const after = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const replayOf = (list = photos) => renderHook(({ items }) => useReplay('p1', items), { initialProps: { items: list } });

describe('useReplay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('plays by itself the first time, one frame after another, then ends on the newest', () => {
    const { result } = replayOf();
    expect(result.current.frame).toBeNull();

    after(AUTOPLAY_DELAY_MS);
    expect(result.current.frame?.id).toBe('a');
    after(FRAME_MS);
    expect(result.current.frame?.id).toBe('b');
    after(FRAME_MS);
    expect(result.current.frame?.id).toBe('c');
    after(FRAME_MS);

    expect(result.current).toMatchObject({ frame: null, playing: false, ended: true });
  });

  it('does not play by itself again, until there is a newer photo', () => {
    const first = replayOf();
    after(AUTOPLAY_DELAY_MS);
    first.unmount();

    const { result, rerender } = replayOf();
    after(AUTOPLAY_DELAY_MS);
    expect(result.current.playing).toBe(false);

    rerender({ items: [...photos, photo('e', 'healthy')] });
    after(AUTOPLAY_DELAY_MS);
    expect(result.current.playing).toBe(true);
  });

  it('plays on request, also when it has been seen', () => {
    localStorage.setItem('rootine-replay-seen:p1', 'd');
    const { result } = replayOf();

    act(() => result.current.play());

    expect(result.current.frame?.id).toBe('a');
  });

  it('still works when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = replayOf();

    after(AUTOPLAY_DELAY_MS);

    expect(result.current.playing).toBe(true);
  });

  it('has nothing to play with one photo', () => {
    const { result } = replayOf(photos.slice(0, 1));
    after(AUTOPLAY_DELAY_MS);

    expect(result.current).toMatchObject({ available: false, playing: false });
  });

  it('never plays under reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion') }));
    const { result } = replayOf();
    after(AUTOPLAY_DELAY_MS);

    expect(result.current).toMatchObject({ available: false, playing: false });
  });
});
