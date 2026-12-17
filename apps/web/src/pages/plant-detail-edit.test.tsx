import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { bedroom, samplePlants } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { PlantDetailPage } from './plant-detail-page';

// Monty (from the default handlers) lives in the living room.
const monty = samplePlants.find((p) => p.id === 'p-monty')!;

const renderDetail = () =>
  renderWithClient(
    <Routes>
      <Route path="/plants/:id" element={<PlantDetailPage />} />
    </Routes>,
    { route: '/plants/p-monty' },
  );

// A tiny fake server for one plant: PATCH changes it, GET returns the changed version.
function fakePlantServer() {
  let current = { ...monty };
  const bodies: unknown[] = [];
  server.use(
    http.get('/api/plants/:id', () => HttpResponse.json({ plant: current })),
    http.patch('/api/plants/:id', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      bodies.push(body);
      current = { ...current, ...body } as typeof current;
      return HttpResponse.json({ plant: current });
    }),
  );
  return { bodies };
}

const openEdit = async () => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Edit plant' }));
  return user;
};

describe('editing a plant', () => {
  it('saves a new nickname and room, then shows them', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    const nickname = screen.getByLabelText('Nickname');
    await user.clear(nickname);
    await user.type(nickname, 'Big Monty');
    await user.selectOptions(screen.getByLabelText('Room'), bedroom.id);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Big Monty' })).toBeVisible();
    expect(await screen.findByText(bedroom.name)).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Big Monty', roomId: bedroom.id }]);
    expect(screen.queryByLabelText('Nickname')).not.toBeInTheDocument();
  });

  it('starts from the current values, and "No room" sends roomId null', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    expect(screen.getByLabelText('Nickname')).toHaveValue('Monty');
    expect(screen.getByLabelText('Room')).toHaveValue(monty.roomId);

    await user.selectOptions(screen.getByLabelText('Room'), '');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('No room', { selector: 'p' })).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Monty', roomId: null }]);
  });

  it('does not send an empty nickname', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    await user.clear(screen.getByLabelText('Nickname'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/nickname/i, { selector: 'p' })).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it('Cancel throws the changes away', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    await user.type(screen.getByLabelText('Nickname'), ' junior');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByRole('heading', { name: 'Monty' })).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it('stays in the form with an error when saving fails, and a retry works', async () => {
    let current = { ...monty };
    let failing = true;
    server.use(
      http.get('/api/plants/:id', () => HttpResponse.json({ plant: current })),
      http.patch('/api/plants/:id', () => {
        if (failing) return HttpResponse.json({ message: 'boom' }, { status: 500 });
        current = { ...current, nickname: 'Monty 2' };
        return HttpResponse.json({ plant: current });
      }),
    );
    renderDetail();
    const user = await openEdit();
    await user.type(screen.getByLabelText('Nickname'), ' 2');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(screen.getByLabelText('Nickname')).toHaveValue('Monty 2');

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Monty 2' })).toBeVisible();
  });
});
