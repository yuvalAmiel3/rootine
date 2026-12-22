import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { bedroom, makeRoom, sampleRooms, samplePlants } from '@/test/fixtures';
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
  await user.click(await screen.findByRole('button', { name: 'Plant options' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Edit plant' }));
  return user;
};

describe('the plant menu and the edit sheet', () => {
  it('keeps Edit and Delete out of the page until the "..." menu is opened', async () => {
    fakePlantServer();
    renderDetail();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Plant options' }));

    expect(screen.queryByRole('button', { name: /edit plant|delete plant/i })).not.toBeInTheDocument();
    expect(await screen.findByRole('menuitem', { name: 'Edit plant' })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Delete plant' })).toBeVisible();
  });

  it('opens Edit as a sheet with the form, and Cancel closes it', async () => {
    fakePlantServer();
    renderDetail();
    const user = await openEdit();

    const sheet = await screen.findByRole('dialog', { name: 'Edit Monty' });
    expect(sheet).toContainElement(screen.getByLabelText('Nickname (optional)'));

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the sheet with Escape, and reopens it with the saved values, not the discarded ones', async () => {
    fakePlantServer();
    renderDetail();
    const user = await openEdit();
    await user.type(screen.getByLabelText('Nickname (optional)'), ' junior');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Plant options' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit plant' }));
    expect(await screen.findByLabelText('Nickname (optional)')).toHaveValue('Monty');
  });
});

describe('the room chips in the edit sheet', () => {
  it('is a radio group named "Room" with the plant\'s room chosen', async () => {
    fakePlantServer();
    renderDetail();
    await openEdit();

    const group = screen.getByRole('radiogroup', { name: 'Room' });
    expect(within(group).getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      'No room',
      ...sampleRooms.map((r) => r.name),
    ]);
    expect(screen.getByRole('radio', { name: 'Living room' })).toBeChecked();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument(); // no <select> any more
  });

  it('"+ New room" creates a room, chooses it, and the plant is saved in it', async () => {
    const { bodies } = fakePlantServer();
    const rooms = [...sampleRooms];
    const office = makeRoom({ id: '99999999-9999-4999-8999-999999999999', name: 'Office', plantCount: 0 });
    server.use(
      http.get('/api/rooms', () => HttpResponse.json({ items: rooms })),
      http.post('/api/rooms', () => (rooms.push(office), HttpResponse.json({ room: office }, { status: 201 }))),
    );
    renderDetail();
    const user = await openEdit();

    await user.click(screen.getByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Office');
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('radio', { name: 'Office' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(bodies).toEqual([{ nickname: 'Monty', roomId: office.id }]));
  });
});

describe('editing a plant', () => {
  it('saves a new nickname and room, then shows them', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    const nickname = screen.getByLabelText('Nickname (optional)');
    await user.clear(nickname);
    await user.type(nickname, 'Big Monty');
    await user.click(screen.getByRole('radio', { name: bedroom.name }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Big Monty' })).toBeVisible();
    expect(await screen.findByText(bedroom.name)).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Big Monty', roomId: bedroom.id }]);
    expect(screen.queryByLabelText('Nickname (optional)')).not.toBeInTheDocument();
  });

  it('starts from the current values, and "No room" sends roomId null', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('Monty');
    expect(screen.getByRole('radio', { name: 'Living room' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'No room' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('No room', { selector: 'p' })).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Monty', roomId: null }]);
  });

  it('clears the nickname with null when the field is emptied (the nickname is optional)', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    await user.clear(screen.getByLabelText('Nickname (optional)'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(bodies).toEqual([{ nickname: null, roomId: monty.roomId }]));
  });

  it('Cancel throws the changes away', async () => {
    const { bodies } = fakePlantServer();
    renderDetail();
    const user = await openEdit();

    await user.type(screen.getByLabelText('Nickname (optional)'), ' junior');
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
    await user.type(screen.getByLabelText('Nickname (optional)'), ' 2');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('Monty 2');

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Monty 2' })).toBeVisible();
  });
});
