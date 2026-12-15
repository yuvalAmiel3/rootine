// TODO(you): tests for useDebouncedValue. Hints:
//  - renderHook from @testing-library/react, with `initialProps` and `rerender` to change the value.
//  - vi.useFakeTimers() in beforeEach and vi.useRealTimers() in afterEach.
//  - Move time with vi.advanceTimersByTime(ms) wrapped in act(...) so React can re-render.
//  - Check that the value does NOT change just before the delay and DOES change right after it.
//  - The interesting one: change the value twice within the delay, and check that only the
//    last value arrives, and that the timer restarted (the first change's timer was cleaned up).
import { describe, it } from 'vitest';

describe('useDebouncedValue', () => {
  it.todo('returns the initial value immediately');
  it.todo('keeps the old value until the delay has passed, then returns the new one');
  it.todo('restarts the wait when the value changes again before the delay is over');
  it.todo('works for non-string values');
});
