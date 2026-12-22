import { describe, expect, it } from 'vitest';
import { dateLabel, greeting } from './greeting';

const at = (hour: number) => new Date(2026, 11, 21, hour, 30);

describe('greeting', () => {
  it.each([
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [17, 'afternoon'],
    [18, 'evening'],
    [23, 'evening'],
    [0, 'evening'],
    [4, 'evening'],
  ])('at %i:30 it says good %s', (hour, part) => {
    expect(greeting(at(hour), 'Yuval')).toEqual({ salutation: `Good ${part}`, name: 'Yuval' });
  });

  it('uses only the first word of the name', () => {
    expect(greeting(at(9), '  Yuval  Amiel ').name).toBe('Yuval');
  });

  it('has no name part without a name', () => {
    expect(greeting(at(9), null)).toEqual({ salutation: 'Good morning', name: null });
    expect(greeting(at(9), undefined).name).toBeNull();
    expect(greeting(at(9), '   ').name).toBeNull();
  });
});

describe('dateLabel', () => {
  it('reads like "Monday, Dec 21"', () => {
    expect(dateLabel(at(9))).toBe('Monday, Dec 21');
  });
});
