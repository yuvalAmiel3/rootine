import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { makePlant } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { PlantDetailPage } from './plant-detail-page';

function HomeStub() {
  return <p>Home screen {useLocation().search}</p>;
}

const renderDetail = (route: string | string[]) =>
  renderWithClient(
    <Routes>
      <Route path="/" element={<HomeStub />} />
      <Route path="/plants/:id" element={<PlantDetailPage />} />
    </Routes>,
    { route },
  );

describe('PlantDetailPage', () => {
  it('shows the plant: species, nickname and room', async () => {
    renderDetail('/plants/p-monty');

    expect(screen.getByRole('status', { name: 'Loading the plant' })).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Monty' })).toBeVisible();
    expect(screen.getByText('Monstera')).toBeVisible();
    expect(await screen.findByText('Living room')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('isolates user-entered right-to-left text, so Hebrew does not reorder the text around it', async () => {
    server.use(
      http.get('/api/plants/:id', () =>
        HttpResponse.json({
          plant: makePlant({ nickname: 'מונטי', speciesLabel: 'מונסטרה', roomId: null }),
        }),
      ),
    );
    renderDetail('/plants/p-monty');

    const title = await screen.findByRole('heading', { name: 'מונטי' });
    expect(within(title).getByText('מונטי').tagName).toBe('BDI');
    expect(screen.getByText('מונסטרה').tagName).toBe('BDI');
  });

  it('shows the species as the title, once, for a plant without a nickname', async () => {
    server.use(
      http.get('/api/plants/:id', () =>
        HttpResponse.json({ plant: makePlant({ nickname: null, speciesLabel: 'Monstera' }) }),
      ),
    );
    renderDetail('/plants/plant-1');

    expect(await screen.findByRole('heading', { name: 'Monstera' })).toBeVisible();
    expect(screen.getAllByText('Monstera')).toHaveLength(1);
  });

  it('says "No room" for a plant that is in no room', async () => {
    server.use(
      http.get('/api/plants/:id', () => HttpResponse.json({ plant: makePlant({ roomId: null }) })),
    );
    renderDetail('/plants/plant-1');

    expect(await screen.findByText('No room')).toBeVisible();
  });

  it.each([404, 400])('says "Plant not found" for a %i (not yours, deleted, or no such id)', async (status) => {
    server.use(http.get('/api/plants/:id', () => HttpResponse.json({ message: 'x' }, { status })));
    renderDetail('/plants/nope');

    expect(await screen.findByRole('heading', { name: 'Plant not found' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to your plants' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an error with Retry for other failures, and recovers', async () => {
    server.use(
      http.get('/api/plants/:id', () => HttpResponse.json({}, { status: 500 }), { once: true }),
    );
    renderDetail('/plants/p-monty');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this plant');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Monty' })).toBeVisible();
  });

  it('goes back in the history, so Home keeps its filters', async () => {
    renderDetail(['/?room=abc', '/plants/p-monty']);

    await userEvent.click(await screen.findByRole('button', { name: 'Go back' }));

    expect(await screen.findByText('Home screen ?room=abc')).toBeVisible();
  });

  it('goes Home when the page was opened directly, since there is nothing to go back to', async () => {
    renderDetail('/plants/p-monty');

    await userEvent.click(await screen.findByRole('button', { name: 'Go back' }));

    expect(await screen.findByText(/Home screen/)).toBeVisible();
  });
});

describe('PlantDetailPage delete', () => {
  const openConfirm = async () => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Plant options' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete plant' }));
    return { user, dialog: await screen.findByRole('dialog', { name: 'Delete Monty?' }) };
  };

  it('asks first, and Cancel deletes nothing', async () => {
    let deletes = 0;
    server.use(
      http.delete('/api/plants/:id', () => {
        deletes += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDetail('/plants/p-monty');

    const { user, dialog } = await openConfirm();
    expect(within(dialog).getByText(/cannot be undone/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deletes).toBe(0);
    expect(screen.getByRole('heading', { name: 'Monty' })).toBeVisible();
  });

  it('deletes the plant when confirmed, then goes Home', async () => {
    let deleted = '';
    server.use(
      http.delete('/api/plants/:id', ({ params }) => {
        deleted = String(params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDetail('/plants/p-monty');

    const { user, dialog } = await openConfirm();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText(/Home screen/)).toBeVisible();
    expect(deleted).toBe('p-monty');
  });

  it('shows that it is deleting, and cannot be confirmed twice', async () => {
    let deletes = 0;
    server.use(
      http.delete('/api/plants/:id', async () => {
        deletes += 1;
        await delay(100);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDetail('/plants/p-monty');

    const { user, dialog } = await openConfirm();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    const busy = await within(dialog).findByRole('button', { name: 'Deleting…' });
    expect(busy).toBeDisabled();
    await user.click(busy);
    expect(await screen.findByText(/Home screen/)).toBeVisible();
    expect(deletes).toBe(1);
  });

  it('keeps the page and says so when the delete fails, and a retry can succeed', async () => {
    server.use(
      http.delete('/api/plants/:id', () => HttpResponse.json({}, { status: 500 }), { once: true }),
      http.delete('/api/plants/:id', () => new HttpResponse(null, { status: 204 })),
    );
    renderDetail('/plants/p-monty');

    const { user, dialog } = await openConfirm();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Could not delete this plant');
    expect(screen.queryByText(/Home screen/)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/Home screen/)).toBeVisible();
  });
});
