import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HistoryPhoto } from '@/lib/history-view';
import { PhotoRow } from './photo-row';

const photo = (id: string, day: number): HistoryPhoto => ({
  id,
  url: `/${id}.jpg`,
  takenAt: `2026-12-${day}T12:00:00.000Z`,
  status: 'healthy',
  tone: 'ok',
  label: 'No problems',
});
const photos = [photo('a', 10), photo('b', 18), photo('c', 30)];
const now = new Date('2026-12-30T15:00:00.000Z');

const renderRow = (playingId: string | null = null, onPick = vi.fn()) => {
  render(<PhotoRow photos={photos} thenId="a" playingId={playingId} now={now} onPick={onPick} />);
  return onPick;
};
const lit = () => screen.getAllByTestId('dot').map((dot) => dot.hasAttribute('data-lit'));

describe('PhotoRow', () => {
  it('lists the photos oldest first, with THEN and NOW labelled', () => {
    renderRow();

    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'DEC 10, No problems, THEN',
      'DEC 18, No problems',
      'DEC 30, No problems, NOW',
    ]);
  });

  it('picks a photo on tap, but not the newest', () => {
    const onPick = renderRow();

    fireEvent.click(screen.getByRole('button', { name: /DEC 30/ }));
    fireEvent.click(screen.getByRole('button', { name: /DEC 18/ }));

    expect(onPick.mock.calls).toEqual([['b']]);
  });

  it('lights the dots up to the photo the replay is on', () => {
    renderRow('b');

    expect(lit()).toEqual([true, true, false]);
  });
});
