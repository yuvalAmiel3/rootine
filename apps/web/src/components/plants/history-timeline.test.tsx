import type { HistoryEntry } from '@rootine/shared';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HistoryTimeline } from './history-timeline';

const NOW = new Date('2026-12-30T12:00:00.000Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 24 * 3600_000).toISOString();

const entry = (id: string, days: number, scan: HistoryEntry['scan'] = null): HistoryEntry => ({
  photo: { id, url: `/photos/${id}.jpg`, takenAt: ago(days) },
  scan,
});
const healthy = (id: string) => ({ analysisId: `scan-${id}`, status: 'healthy' as const, symptoms: [], note: null });
const yellow = (id: string) => ({ analysisId: `scan-${id}`, status: 'symptom' as const, symptoms: ['yellowing_lower_leaves' as const], note: null });

// Newest first, as GET /api/plants/:id/history gives them.
const today = entry('p3', 0, healthy('p3'));
const twoWeeks = entry('p2', 14, healthy('p2'));
const threeWeeks = entry('p1', 21, yellow('p1'));

const items = () => screen.getAllByRole('listitem');
const renderTimeline = (list: HistoryEntry[]) => render(<HistoryTimeline items={list} now={NOW} />);

describe('HistoryTimeline', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is a list named "History" with one item per photo, in the order given', () => {
    renderTimeline([today, twoWeeks, threeWeeks]);

    expect(screen.getByRole('list', { name: 'History' })).toBeVisible();
    expect(items()).toHaveLength(3);
    expect(items().map((li) => li.textContent)).toEqual([
      expect.stringContaining('TODAY'),
      expect.stringContaining('2 WEEKS AGO'),
      expect.stringContaining('3 WEEKS AGO'),
    ]);
  });

  it('shows how long ago, what the scan found and the photo, on each item', () => {
    renderTimeline([threeWeeks]);

    const li = items()[0]!;
    expect(within(li).getByText('3 WEEKS AGO')).toBeVisible();
    expect(within(li).getByText('Yellow leaves spotted')).toBeVisible();
    expect(within(li).getByRole('img', { name: 'Photo from 3 weeks ago' })).toHaveAttribute('src', '/photos/p1.jpg');
  });

  it('shows the symptoms the others by name on a detail line', () => {
    const two: HistoryEntry = entry('p9', 3, { analysisId: 's', status: 'symptom', symptoms: ['brown_tips', 'pests_visible'], note: null });

    renderTimeline([two]);

    expect(screen.getByText('Pests spotted')).toBeVisible();
    expect(screen.getByText('Also spotted: Brown leaf tips.')).toBeVisible();
  });

  it('shows "Not read" for a photo with no scan, and still shows the photo', () => {
    renderTimeline([entry('p4', 5)]);

    const li = items()[0]!;
    expect(within(li).getByText('Not read')).toBeVisible();
    expect(within(li).getByText("We couldn't read this photo.")).toBeVisible();
    expect(within(li).getByRole('img', { name: 'Photo from 5 days ago' })).toBeVisible();
  });

  it('marks each item with its tone, for the dot and the card (ok, warn, quiet)', () => {
    renderTimeline([today, threeWeeks, entry('p4', 30)]);

    expect(items().map((li) => li.getAttribute('data-tone'))).toEqual(['ok', 'warn', 'quiet']);
  });

  it('renders nothing for a plant with no photos (no empty list)', () => {
    const { container } = renderTimeline([]);

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  describe('keys: an item is the photo, not its position', () => {
    it('keeps the items that were there when a newer photo is added on top', () => {
      const { rerender } = renderTimeline([twoWeeks, threeWeeks]);
      const [beforeTwo, beforeThree] = items();

      rerender(<HistoryTimeline items={[today, twoWeeks, threeWeeks]} now={NOW} />);

      const after = items();
      expect(after).toHaveLength(3);
      expect(after[1]).toBe(beforeTwo); // the very same DOM nodes, moved down, not rebuilt
      expect(after[2]).toBe(beforeThree);
    });

    it('keeps the others when one in the middle is removed', () => {
      const { rerender } = renderTimeline([today, twoWeeks, threeWeeks]);
      const [beforeToday, , beforeThree] = items();

      rerender(<HistoryTimeline items={[today, threeWeeks]} now={NOW} />);

      expect(items()).toHaveLength(2);
      expect(items()[0]).toBe(beforeToday);
      expect(items()[1]).toBe(beforeThree);
    });

    it('gives React no "unique key" warning', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

      renderTimeline([today, twoWeeks, threeWeeks]);

      expect(error).not.toHaveBeenCalled();
    });
  });
});
