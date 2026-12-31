import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { PlantHistoryPage } from './plant-history-page';

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600_000).toISOString();
const entry = (id: string, days: number, scan: object | null) => ({ photo: { id, url: `/${id}.jpg`, takenAt: daysAgo(days) }, scan });
const yellow = { analysisId: 's1', status: 'symptom', symptoms: ['yellowing_lower_leaves'], note: null };
const healthy = { analysisId: 's2', status: 'healthy', symptoms: [], note: null };

const recovered = {
  items: [entry('d', 0, healthy), entry('c', 7, healthy), entry('b', 14, yellow), entry('a', 21, yellow)],
  status: 'recovered',
  recovery: { fromPhotoId: 'a', toPhotoId: 'c', resolvedSymptoms: ['yellowing_lower_leaves'], days: 14 },
  compare: { beforePhotoId: 'a', afterPhotoId: 'd', comparable: true, gone: [], still: [], new: [] },
};

const serve = (body: object) => server.use(http.get('/api/plants/:id/history', () => HttpResponse.json(body)));
const renderHistory = () =>
  renderWithClient(
    <Routes>
      <Route path="/plants/:id/history" element={<PlantHistoryPage />} />
    </Routes>,
    { route: '/plants/p-monty/history' },
  );

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const thenPhoto = () => screen.getByRole('img', { name: /^Monty, / });
const reducedMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion') }));

describe('PlantHistoryPage', () => {
  // The replay has its own tests (use-replay); here it has been seen, so nothing moves by itself.
  beforeEach(() => localStorage.setItem('rootine-replay-seen:p-monty', 'd'));
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('recovered: the headline with the plant\'s name, the pair and the row', async () => {
    serve(recovered);
    renderHistory();

    expect(await heading('Recovered within 2 weeks')).toBeVisible();
    expect(await screen.findByText("Monty's looking healthy again.")).toBeVisible();
    expect(screen.getByText('Monstera · 4 photos')).toBeVisible();
    expect(screen.getByText(/^THEN · /)).toBeVisible();
    expect(screen.getByText(/^NOW · /)).toBeVisible();
    expect(screen.getByText('Each photo read on its own.')).toBeVisible();
    expect(screen.getByRole('list', { name: 'All photos' })).toBeVisible();
    expect(thenPhoto()).toHaveAttribute('src', '/a.jpg');
  });

  it('steady: both photos green, and no row for two photos', async () => {
    serve({ items: [entry('d', 0, healthy), entry('a', 9, healthy)], status: 'steady', recovery: null, compare: null });
    renderHistory();

    expect(await heading('Steady')).toBeVisible();
    for (const ring of screen.getAllByTestId('ring')) expect(ring).toHaveClass('border-ok');
    expect(screen.queryByRole('list', { name: 'All photos' })).not.toBeInTheDocument();
    expect(screen.getByText("Hold today's photo to see before.")).toBeVisible();
  });

  it.each([
    ['a date still ahead', 5, /^Another one after [A-Z][a-z]{2} \d{1,2}(, \d{4})? will tell us if it's holding\.$/],
    ['a date that has passed', -1, /^It's been over a week\. A new photo will tell us if it's holding\.$/],
  ])('looking better, with %s', async (_, daysAhead, card) => {
    serve({
      items: [entry('d', 0, healthy), entry('a', 2, yellow)],
      status: 'looking_better',
      recovery: null,
      confirmAfter: daysAgo(-daysAhead),
      compare: null,
    });
    renderHistory();

    expect(await heading('Looking better')).toBeVisible();
    expect(screen.getByText('Take another photo in a few days to be sure.')).toBeVisible();
    expect(screen.getByText(card)).toBeVisible();
  });

  it('needs a look: the newest photo has an orange frame', async () => {
    serve({ items: [entry('d', 0, yellow), entry('a', 9, healthy)], status: 'needs_a_look', recovery: null, compare: null });
    renderHistory();

    expect(await heading('Needs a look')).toBeVisible();
    expect(screen.getAllByTestId('ring')[1]).toHaveClass('border-warn');
  });

  it('first photo: one big photo and an invitation, no pair, row or replay', async () => {
    serve({ items: [entry('a', 0, healthy)], status: 'first_photo', recovery: null, compare: null });
    renderHistory();

    expect(await heading('First photo')).toBeVisible();
    expect(screen.getByText('Add a second photo in about a week.')).toBeVisible();
    expect(screen.getAllByTestId('ring')).toHaveLength(1);
    expect(screen.queryByText(/THEN|NOW ·/)).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'All photos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replay' })).not.toBeInTheDocument();
  });

  it('puts a tapped photo on the left', async () => {
    serve(recovered);
    renderHistory();
    const row = await screen.findByRole('list', { name: 'All photos' });

    await userEvent.click(within(row).getAllByRole('button')[1]!);

    expect(thenPhoto()).toHaveAttribute('src', '/b.jpg');
  });

  it('shows the latest two cards, and the rest on request', async () => {
    serve(recovered);
    renderHistory();
    const cards = () => within(screen.getByRole('list', { name: 'History' })).getAllByRole('listitem');
    await screen.findByRole('list', { name: 'History' });
    expect(cards()).toHaveLength(2);

    await userEvent.click(screen.getByRole('button', { name: 'Show all 4 photos' }));

    expect(cards()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
  });

  it('plays the replay from the button, lighting the row as it goes', async () => {
    serve(recovered);
    renderHistory();

    await userEvent.click(await screen.findByRole('button', { name: 'Replay' }));

    expect(screen.getByTestId('scan')).toBeInTheDocument();
    expect(screen.getAllByTestId('dot').filter((dot) => dot.hasAttribute('data-lit'))).toHaveLength(1);
  });

  it('plays by itself when there is a photo it has not shown yet', async () => {
    localStorage.clear();
    serve(recovered);
    renderHistory();
    await screen.findByRole('list', { name: 'All photos' });

    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

    expect(screen.getByTestId('scan')).toBeInTheDocument();
    expect(localStorage.getItem('rootine-replay-seen:p-monty')).toBe('d');
  });

  it('has no replay under reduced motion', async () => {
    reducedMotion();
    serve(recovered);
    renderHistory();
    await heading('Recovered within 2 weeks');

    expect(screen.queryByRole('button', { name: 'Replay' })).not.toBeInTheDocument();
  });

  it('says there are no photos for a plant with none', async () => {
    renderHistory();

    expect(await screen.findByText('No photos of this plant yet.')).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('says "Plant not found" for a plant that is not yours, with a way home', async () => {
    server.use(http.get('/api/plants/:id/history', () => HttpResponse.json({ message: 'x' }, { status: 404 })));
    renderHistory();

    expect(await screen.findByText('Plant not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to your plants' })).toHaveAttribute('href', '/');
  });

  it('shows an error with Retry for other failures, and recovers', async () => {
    let calls = 0;
    server.use(
      http.get('/api/plants/:id/history', () =>
        ++calls === 1
          ? HttpResponse.json({ message: 'x' }, { status: 500 })
          : HttpResponse.json({ items: [entry('a', 0, healthy)], status: 'first_photo', recovery: null, compare: null }),
      ),
    );
    renderHistory();

    await screen.findByText('Could not load the history. Please try again.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await heading('First photo')).toBeVisible();
  });
});
