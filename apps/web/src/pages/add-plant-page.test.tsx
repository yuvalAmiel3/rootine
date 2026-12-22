import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bedroom, makePlant, makeRoom, sampleRooms } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { AddPlantPage } from './add-plant-page';
import { HomePage } from './home-page';

// The browser's image decoding does not exist in jsdom.
vi.mock('@/lib/resize-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/resize-image')>()),
  resizeImage: () => Promise.resolve(new Blob(['jpeg'])),
}));

const renderAdd = () =>
  renderWithClient(
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/plants/new" element={<AddPlantPage />} />
      <Route path="/plants/:id" element={<p>Plant page</p>} />
    </Routes>,
    { route: '/plants/new' },
  );

// Records the bodies of POST /api/plants and answers with a plant built from them.
function fakeCreatePlant() {
  const bodies: Record<string, unknown>[] = [];
  server.use(
    http.post('/api/plants', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      bodies.push(body);
      return HttpResponse.json({ plant: makePlant({ id: 'p-new', ...body }) }, { status: 201 });
    }),
  );
  return bodies;
}

const fill = async (user: ReturnType<typeof userEvent.setup>, nickname: string, species: string) => {
  await user.type(await screen.findByLabelText('Nickname (optional)'), nickname);
  await user.type(screen.getByLabelText('Species'), species);
};

describe('AddPlantPage', () => {
  it('adds a plant with a room, then opens it', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await fill(user, 'Fernie', 'Boston fern');
    await user.selectOptions(screen.getByLabelText('Room'), bedroom.id);
    await user.click(screen.getByRole('button', { name: 'Add plant' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Fernie', speciesLabel: 'Boston fern', roomId: bedroom.id }]);
  });

  it('lists the rooms, and "No room" sends roomId null', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await fill(user, 'Fernie', 'Boston fern');
    const options = screen.getByLabelText('Room').querySelectorAll('option');
    expect([...options].map((o) => o.textContent)).toEqual([
      'No room',
      ...sampleRooms.map((r) => r.name),
    ]);
    await user.click(screen.getByRole('button', { name: 'Add plant' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Fernie', speciesLabel: 'Boston fern', roomId: null }]);
  });

  it('does not send anything while the nickname or species is empty', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await user.click(await screen.findByRole('button', { name: 'Add plant' }));

    expect(await screen.findAllByText(/required|at least|enter/i)).not.toHaveLength(0);
    expect(bodies).toEqual([]);
    expect(screen.queryByText('Plant page')).not.toBeInTheDocument();
  });

  it('stays on the form with an error when adding fails, and a retry works', async () => {
    let failing = true;
    server.use(
      http.post('/api/plants', () =>
        failing
          ? HttpResponse.json({ message: 'boom' }, { status: 500 })
          : HttpResponse.json({ plant: makePlant({ id: 'p-new' }) }, { status: 201 }),
      ),
    );
    const user = userEvent.setup();
    renderAdd();
    await fill(user, 'Fernie', 'Boston fern');

    await user.click(screen.getByRole('button', { name: 'Add plant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not add the plant');
    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('Fernie');

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Add plant' }));
    expect(await screen.findByText('Plant page')).toBeVisible();
  });
});

describe('creating a room from the add form', () => {
  // A tiny fake server for rooms: POST adds one, GET lists them.
  function fakeRooms(duplicate = false) {
    const rooms = [...sampleRooms];
    server.use(
      http.get('/api/rooms', () => HttpResponse.json({ items: rooms })),
      http.post('/api/rooms', async ({ request }) => {
        if (duplicate) return HttpResponse.json({ message: 'exists' }, { status: 409 });
        const { name } = (await request.json()) as { name: string };
        const room = makeRoom({ id: '99999999-9999-4999-8999-999999999999', name, plantCount: 0 });
        rooms.push(room);
        return HttpResponse.json({ room }, { status: 201 });
      }),
    );
  }

  it('adds the room, selects it, and the plant is created in it', async () => {
    fakeRooms();
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();
    await fill(user, 'Desky', 'Cactus');

    await user.click(screen.getByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Office');
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('option', { name: 'Office' })).toBeInTheDocument();
    expect(screen.getByLabelText('Room')).toHaveDisplayValue('Office');
    expect(screen.queryByLabelText('New room name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add plant' }));
    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([
      { nickname: 'Desky', speciesLabel: 'Cactus', roomId: '99999999-9999-4999-8999-999999999999' },
    ]);
  });

  it('Enter in the room box adds the room and does not submit the plant', async () => {
    fakeRooms();
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();
    await fill(user, 'Desky', 'Cactus');

    await user.click(screen.getByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Office{Enter}');

    expect(await screen.findByRole('option', { name: 'Office' })).toBeInTheDocument();
    expect(bodies).toEqual([]);
    expect(screen.queryByText('Plant page')).not.toBeInTheDocument();
  });

  it('says so when the room name is already taken', async () => {
    fakeRooms(true);
    const user = userEvent.setup();
    renderAdd();

    await user.click(await screen.findByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Kitchen');
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already have a room');
    expect(screen.getByLabelText('New room name')).toHaveValue('Kitchen');
  });

  it('does not send an empty room name', async () => {
    let posts = 0;
    server.use(http.post('/api/rooms', () => (posts++, HttpResponse.json({}, { status: 500 }))));
    const user = userEvent.setup();
    renderAdd();

    await user.click(await screen.findByRole('button', { name: '+ New room' }));
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(posts).toBe(0);
  });
});

describe('AddPlantPage: identify from photo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pre-fills only the Species field with the chosen candidate; nothing is saved until Add', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
    const bodies = fakeCreatePlant();
    server.use(
      http.post('/api/plants/identify', () =>
        HttpResponse.json({
          isPlant: true,
          candidates: [{ commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 }],
          note: null,
        }),
      ),
    );
    const user = userEvent.setup();
    renderAdd();

    await user.upload(await screen.findByLabelText('Photo to identify'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
    await user.click(await screen.findByRole('button', { name: /Swiss cheese plant/ }));

    expect(screen.getByLabelText('Species')).toHaveValue('Swiss cheese plant');
    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('');
    expect(bodies).toHaveLength(0);

    await user.type(screen.getByLabelText('Nickname (optional)'), 'Monty');
    await user.click(screen.getByRole('button', { name: 'Add plant' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ nickname: 'Monty', speciesLabel: 'Swiss cheese plant' });
  });
});

describe('AddPlantPage: starting from the bottom nav and loading', () => {
  it('shows the identify button and the form at once, while the rooms are still loading', async () => {
    server.use(http.get('/api/rooms', async () => (await delay(5000), HttpResponse.json({ items: [] }))));
    renderAdd();

    expect(await screen.findByRole('button', { name: 'Identify from photo' })).toBeVisible();
    expect(screen.getByLabelText('Nickname (optional)')).toBeVisible();
    expect(screen.getByRole('status', { name: 'Loading your rooms' })).toBeVisible();
  });

  it('removes the "identify" flag from the history entry after using it', async () => {
    const seen: unknown[] = [];
    const Probe = () => (seen.push(useLocation().state), null);
    renderWithClient(
      <>
        <Probe />
        <Routes>
          <Route path="/plants/new" element={<AddPlantPage />} />
        </Routes>
      </>,
      { route: { pathname: '/plants/new', state: { identify: true } } },
    );

    await screen.findByLabelText('Photo to identify');

    await waitFor(() => expect(seen.at(-1)).toBeNull());
    expect(seen[0]).toEqual({ identify: true });
  });
});

describe('Home "Add plant" button', () => {
  it('opens the add form', async () => {
    const user = userEvent.setup();
    renderWithClient(
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/plants/new" element={<AddPlantPage />} />
      </Routes>,
    );

    await user.click(await screen.findByRole('link', { name: 'Add plant' }));

    expect(await screen.findByRole('heading', { name: 'Add a plant' })).toBeVisible();
  });
});

describe('AddPlantPage without a nickname', () => {
  it('labels the field optional and sends null when it is left empty', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await user.type(await screen.findByLabelText('Species'), 'Boston fern');
    await user.click(screen.getByRole('button', { name: 'Add plant' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: null, speciesLabel: 'Boston fern', roomId: null }]);
  });
});
