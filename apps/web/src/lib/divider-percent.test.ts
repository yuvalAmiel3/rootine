import { describe, expect, it } from 'vitest';
import { dividerPercent } from './divider-percent';

describe('dividerPercent', () => {
  it('is 0 at the left edge, 100 at the right edge and 50 in the middle', () => {
    expect(dividerPercent(0, 0, 200)).toBe(0);
    expect(dividerPercent(200, 0, 200)).toBe(100);
    expect(dividerPercent(100, 0, 200)).toBe(50);
  });

  it('is the share of the width the pointer is in', () => {
    expect(dividerPercent(50, 0, 200)).toBe(25);
    expect(dividerPercent(150, 0, 200)).toBe(75);
    expect(dividerPercent(1, 0, 3)).toBeCloseTo(33.3333, 3); // not rounded
  });

  it('measures from the frame\'s left edge, not from the screen\'s', () => {
    // A frame 300 wide that starts 20px from the screen's left edge.
    expect(dividerPercent(20, 20, 300)).toBe(0);
    expect(dividerPercent(170, 20, 300)).toBe(50);
    expect(dividerPercent(320, 20, 300)).toBe(100);
  });

  it('stops at 0 when the pointer is left of the frame', () => {
    expect(dividerPercent(-50, 0, 200)).toBe(0);
    expect(dividerPercent(5, 20, 300)).toBe(0);
  });

  it('stops at 100 when the pointer is right of the frame', () => {
    expect(dividerPercent(250, 0, 200)).toBe(100);
    expect(dividerPercent(10_000, 20, 300)).toBe(100);
  });

  it('puts the divider in the middle for a frame with no width, never NaN or Infinity', () => {
    expect(dividerPercent(0, 0, 0)).toBe(50);
    expect(dividerPercent(120, 20, 0)).toBe(50);
    expect(dividerPercent(-5, 20, 0)).toBe(50);
  });

  it('also treats a negative width as no width', () => {
    expect(dividerPercent(10, 0, -200)).toBe(50);
  });

  it('puts the divider in the middle when a number is not a number', () => {
    expect(dividerPercent(Number.NaN, 0, 200)).toBe(50);
    expect(dividerPercent(100, Number.NaN, 200)).toBe(50);
    expect(dividerPercent(100, 0, Number.NaN)).toBe(50);
  });

  it('always answers a number from 0 to 100', () => {
    for (const x of [-1e9, -1, 0, 0.5, 99.9, 100, 1e9]) {
      const percent = dividerPercent(x, 10, 90);
      expect(percent).toBeGreaterThanOrEqual(0);
      expect(percent).toBeLessThanOrEqual(100);
    }
  });
});
