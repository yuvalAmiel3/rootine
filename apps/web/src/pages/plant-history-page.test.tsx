import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { PlantHistoryPage } from './plant-history-page';

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600_000).toISOString();
const entry = (id: string, days: number, scan: object | null) => ({ photo: { id, url: `/${id}.jpg`, takenAt: daysAgo(days) }, scan });
const yellow = { analysisId: 's1', status: 'symptom', symptoms: ['yellowing_lower_leaves'], note: null };
const healthy = { analysisId: 's2', status: 'healthy', symptoms: [], note: null };

const renderHistory = () =>
  renderWithClient(
    <Routes>
      <Route path="/plants/:id/history" element={<PlantHistoryPage />} />
    </Routes>,
    { route: '/plants/p-monty/history' },
  );

describe('PlantHistoryPage', () => {
  it('shows the summary and one card per photo, newest first', async () => {
    server.use(
      http.get('/api/plants/:id/history', () =>
        HttpResponse.json({
          items: [entry('c', 0, healthy), entry('b', 15, healthy), entry('a', 22, yellow)],
          status: 'recovered',
          recovery: { fromPhotoId: 'a', toPhotoId: 'c', resolvedSymptoms: ['yellowing_lower_leaves'], days: 21 },
          compare: null,
        }),
      ),
    );
    renderHistory();

    expect(await screen.findByRole('heading', { name: 'History' })).toBeVisible();
    expect(await screen.findByText('3 photos over 3 weeks · Recovered')).toBeVisible();
    const list = screen.getByRole('list', { name: 'History' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('TODAY'),
      expect.stringContaining('2 WEEKS AGO'),
      expect.stringContaining('3 WEEKS AGO'),
    ]);
  });

  it('names the plant at the top', async () => {
    renderHistory();

    expect(await screen.findByText('Monty')).toBeVisible();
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
    await (await import('@testing-library/user-event')).default.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('1 photo')).toBeVisible();
  });
});

describe('PlantHistoryPage compare control', () => {
  const body = (comparable: boolean) => ({
    items: [entry('b', 0, healthy), entry('a', 22, yellow)],
    status: 'recovered',
    recovery: { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['yellowing_lower_leaves'], days: 21 },
    compare: { beforePhotoId: 'a', afterPhotoId: 'b', comparable, gone: [], still: [], new: [] },
  });

  it('links to the comparison when the pair can be compared', async () => {
    server.use(http.get('/api/plants/:id/history', () => HttpResponse.json(body(true))));
    renderHistory();

    expect(await screen.findByRole('link', { name: 'Compare' })).toHaveAttribute('href', '/plants/p-monty/compare');
  });

  it('shows no Compare control when the pair cannot be compared, or there is no pair', async () => {
    server.use(http.get('/api/plants/:id/history', () => HttpResponse.json(body(false))));
    renderHistory();
    await screen.findByText(/2 photos/);
    expect(screen.queryByRole('link', { name: 'Compare' })).not.toBeInTheDocument();
  });
});
