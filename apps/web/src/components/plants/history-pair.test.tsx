import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { HistoryPhoto } from '@/lib/history-view';
import { HistoryPair } from './history-pair';

const then: HistoryPhoto = { id: 'a', url: '/a.jpg', takenAt: '2026-12-09T12:00:00.000Z', status: 'symptom', tone: 'warn', label: 'Yellow leaves' };
const newest: HistoryPhoto = { id: 'b', url: '/b.jpg', takenAt: '2026-12-30T12:00:00.000Z', status: 'healthy', tone: 'ok', label: 'No problems' };
const middle: HistoryPhoto = { ...then, id: 'c', url: '/c.jpg', takenAt: '2026-12-18T12:00:00.000Z' };
const photos = [then, middle, newest];
const now = new Date('2026-12-30T15:00:00.000Z');

const renderPair = (frame: HistoryPhoto | null = null) =>
  render(<HistoryPair name="Monty" photos={photos} then={then} newest={newest} frame={frame} ended={false} now={now} />);

const tile = () => screen.getByRole('button', { name: /Today's photo/ });
const shownSrc = () => tile().querySelector('img[data-shown]')?.getAttribute('src');
const rightRing = () => screen.getAllByTestId('ring')[1];

describe('HistoryPair', () => {
  it('shows each photo with its date, its own reading and a frame in that colour', () => {
    renderPair();

    expect(screen.getByText('THEN · DEC 9')).toBeVisible();
    expect(screen.getByText('NOW · DEC 30')).toBeVisible();
    expect(screen.getByText('Yellow leaves')).toBeVisible();
    expect(screen.getByText('No problems')).toBeVisible();
    expect(screen.getAllByTestId('ring')[0]).toHaveClass('border-warn');
    expect(rightRing()).toHaveClass('border-ok');
    expect(shownSrc()).toBe('/b.jpg');
  });

  it('replaces the left photo when another one is picked', () => {
    const { rerender } = renderPair();

    rerender(<HistoryPair name="Monty" photos={photos} then={{ ...then, id: 'c', url: '/c.jpg' }} newest={newest} frame={null} ended={false} now={now} />);

    expect(screen.getAllByRole('img', { name: /^Monty, / }).map((img) => img.getAttribute('src'))).toEqual(['/c.jpg']);
  });

  it('shows the THEN photo while the newest is held, and goes back on release', () => {
    renderPair();

    fireEvent.pointerDown(tile());
    expect(screen.getByText('DEC 9 · BEFORE')).toBeVisible();
    expect(shownSrc()).toBe('/a.jpg');
    expect(rightRing()).toHaveClass('border-foreground');

    fireEvent.pointerUp(tile());
    expect(screen.getByText('NOW · DEC 30')).toBeVisible();
    expect(shownSrc()).toBe('/b.jpg');
  });

  it.each([' ', 'Enter'])('does the same with the %j key', (key) => {
    renderPair();

    fireEvent.keyDown(tile(), { key });
    expect(screen.getByText('DEC 9 · BEFORE')).toBeVisible();
    fireEvent.keyUp(tile(), { key });
    expect(screen.getByText('NOW · DEC 30')).toBeVisible();
  });

  it('shows the replay frame with a scan line, and ignores holding meanwhile', () => {
    renderPair(middle);

    fireEvent.pointerDown(tile());

    expect(screen.getByText('DEC 18')).toBeVisible();
    expect(shownSrc()).toBe('/c.jpg');
    expect(screen.getByTestId('scan')).toBeInTheDocument();
  });
});
