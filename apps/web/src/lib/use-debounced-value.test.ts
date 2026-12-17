import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from './use-debounced-value';

describe('useDebouncedValue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the initial value immediately', () => {
    const { result } = renderHook(() => useDebouncedValue('a', 300));
    expect(result.current).toBe('a');
  });

  it('keeps the old value until the delay has passed, then returns the new one', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 300),
      { initialProps: { value: 'a' } },
    );

    rerender({ value: 'b' }); // the user typed "b"

    act(() => vi.advanceTimersByTime(299));
    expect(result.current).toBe('a'); // one ms before the delay

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('b'); // exactly at the delay
  });

  it('restarts the wait when the value changes again before the delay is over', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 300),
      { initialProps: { value: 'a' } },
    );

    rerender({ value: 'b' });
    act(() => vi.advanceTimersByTime(200)); // typing again before b's timer is done
    rerender({ value: 'c' });

    act(() => vi.advanceTimersByTime(200)); // 400 ms after b, but only 200 after c
    expect(result.current).toBe('a');

    act(() => vi.advanceTimersByTime(100)); // 300 ms after c
    expect(result.current).toBe('c');
  });

  it('works for non-string values', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 300),
      { initialProps: { value: 1 } },
    );

    rerender({ value: 2 });
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe(2);
  });
});