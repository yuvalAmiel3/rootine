import type { HealthStatus } from '@rootine/shared';
import { describe, expect, it } from 'vitest';
import { pickReplayFrames } from './pick-replay-frames';

// One letter per reading, oldest first: h = healthy, s = symptom, u = unclear. The id of a reading is
// its position, so the expected ids say exactly which photos were picked.
const statuses: Record<string, HealthStatus> = { h: 'healthy', s: 'symptom', u: 'unclear' };
const readings = (letters: string) => [...letters].map((letter, id) => ({ id, status: statuses[letter]! }));
const picked = (letters: string, max?: number) => pickReplayFrames(readings(letters), max).map((r) => r.id);

describe('pickReplayFrames', () => {
  it('gives nothing for no readings', () => {
    expect(picked('')).toEqual([]);
  });

  it('gives the only reading once', () => {
    expect(picked('h')).toEqual([0]);
  });

  it('gives the first and the last, also when nothing changed', () => {
    expect(picked('hhhhh')).toEqual([0, 4]);
  });

  it('keeps every reading whose status differs from the one before it, in order', () => {
    expect(picked('hsshhh')).toEqual([0, 1, 3, 5]);
  });

  it('counts unclear as a status of its own', () => {
    expect(picked('ssussh')).toEqual([0, 2, 3, 5]);
  });

  it('does not repeat the last reading when it is itself a change', () => {
    expect(picked('sssh')).toEqual([0, 3]);
  });

  it('gives back the same objects, and leaves the list as it was', () => {
    const list = readings('hssh');
    const copy = [...list];

    const result = pickReplayFrames(list);

    expect(result[1]).toBe(list[1]);
    expect(list).toEqual(copy);
  });

  it('keeps all of them when there are exactly as many as the maximum', () => {
    expect(picked('hshshs')).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps at most 6 by default: the first, the last and the latest changes', () => {
    // Every reading is a change: 0 stays, then the newest five.
    expect(picked('hshshshsh')).toEqual([0, 4, 5, 6, 7, 8]);
  });

  it('keeps the latest changes when the last reading is not a change', () => {
    // Changes at 1 to 6; 8 is the last and changes nothing.
    expect(picked('hshshshhh', 4)).toEqual([0, 5, 6, 8]);
  });

  it('keeps only the first and the last with a maximum of 2', () => {
    expect(picked('hshsh', 2)).toEqual([0, 4]);
  });
});
