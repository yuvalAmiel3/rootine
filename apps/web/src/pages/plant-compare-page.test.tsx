import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { PlantComparePage } from './plant-compare-page';

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600_000).toISOString();
const entry = (id: string, days: number, scan: object | null) => ({ photo: { id, url: `/${id}.jpg`, takenAt: daysAgo(days) }, scan });
const yellow = { analysisId: 's1', status: 'symptom', symptoms: ['yellowing_lower_leaves'], note: 'SECRET MODEL TEXT' };
const healthy = { analysisId: 's2', status: 'healthy', symptoms: [], note: null };
const compare = (over = {}) => ({ beforePhotoId: 'a', afterPhotoId: 'c', comparable: true, gone: ['yellowing_lower_leaves'], still: [], new: [], ...over });
const recovered = {
  items: [entry('c', 0.1, healthy), entry('b', 15, healthy), entry('a', 22.5, yellow)],
  status: 'recovered',
  recovery: { fromPhotoId: 'a', toPhotoId: 'c', resolvedSymptoms: ['yellowing_lower_leaves'], days: 21 },
  compare: compare(),
};
const serve = (body: object) => server.use(http.get('/api/plants/:id/history', () => HttpResponse.json(body)));

const renderCompare = () =>
  renderWithClient(
    <Routes>
      <Route path="/plants/:id/compare" element={<PlantComparePage />} />
    </Routes>,
    { route: '/plants/p-monty/compare' },
  );

describe('PlantComparePage', () => {
  it('has the plant page\'s headline, with "Monty\'s looking healthy again." under it', async () => {
    serve(recovered);
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Recovered in 3 weeks' })).toBeVisible();
    expect(screen.getByText("Monty's looking healthy again.")).toBeVisible();
  });

  it('shows the pair the rule picked, the older photo on the left, with the labels', async () => {
    serve(recovered);
    renderCompare();

    expect(await screen.findByAltText('Monty 3 weeks ago')).toHaveAttribute('src', '/a.jpg');
    expect(screen.getByAltText('Monty today')).toHaveAttribute('src', '/c.jpg'); // not the middle photo, b
    expect(screen.getByText('3 WEEKS AGO')).toBeVisible();
    expect(screen.getByText('TODAY')).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Drag to compare' })).toBeVisible();
  });

  it('says what each photo\'s own scan found, and never that anything changed', async () => {
    serve(recovered);
    renderCompare();

    expect(await screen.findByText('3 weeks ago: Yellow leaves spotted')).toBeVisible();
    expect(screen.getByText('Today: No problems spotted')).toBeVisible();
    expect(document.body).not.toHaveTextContent(/gone|green|SECRET MODEL TEXT/i);
  });

  it('keeps the note about the AI, and has no feedback or save controls, only Close', async () => {
    serve(recovered);
    renderCompare();

    expect(await screen.findByText('Health read by AI. Angle and light can change what it sees.')).toBeVisible();
    expect(screen.queryByText('Was this right?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeVisible();
  });

  it('closes like Back: to the plant when the page was opened directly', async () => {
    serve(recovered);
    renderWithClient(
      <Routes>
        <Route path="/plants/:id" element={<p>Plant page</p>} />
        <Route path="/plants/:id/compare" element={<PlantComparePage />} />
      </Routes>,
      { route: '/plants/p-monty/compare' },
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Close' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
  });

  it('works while the problem lasts: "Needs a look", the older photo being where it started', async () => {
    serve({
      items: [entry('b', 1, yellow), entry('a', 9, healthy)],
      status: 'needs_a_look',
      recovery: null,
      compare: compare({ beforePhotoId: 'a', afterPhotoId: 'b', gone: [], new: ['yellowing_lower_leaves'] }),
    });
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Needs a look' })).toBeVisible();
    expect(screen.getByText('9 days ago: No problems spotted')).toBeVisible();
    expect(screen.getByText('Yesterday: Yellow leaves spotted')).toBeVisible();
  });

  it('says there is nothing to compare when the rule says the pair is not comparable (a typed address)', async () => {
    serve({ ...recovered, compare: compare({ comparable: false }) });
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Nothing to compare yet' })).toBeVisible();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Monty/ })).toHaveAttribute('href', '/plants/p-monty');
  });

  it('says there is nothing to compare for a plant with one photo', async () => {
    serve({ items: [entry('a', 0, healthy)], status: 'first_photo', recovery: null, compare: null });
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Nothing to compare yet' })).toBeVisible();
  });

  it('says "Plant not found" for a plant that is not yours', async () => {
    server.use(http.get('/api/plants/:id/history', () => HttpResponse.json({ message: 'x' }, { status: 404 })));
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Plant not found' })).toBeVisible();
  });

  it('shows an error with Retry for other failures, and recovers', async () => {
    let calls = 0;
    server.use(http.get('/api/plants/:id/history', () => (++calls === 1 ? HttpResponse.json({ message: 'x' }, { status: 500 }) : HttpResponse.json(recovered))));
    renderCompare();

    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Recovered in 3 weeks' })).toBeVisible();
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
  });
});
