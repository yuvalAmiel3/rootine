import { screen, waitFor, within } from '@testing-library/react';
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
    await user.click(screen.getByRole('radio', { name: bedroom.name }));
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Fernie', speciesLabel: 'Boston fern', roomId: bedroom.id }]);
  });

  it('lists the rooms, and "No room" sends roomId null', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await fill(user, 'Fernie', 'Boston fern');
    const chips = within(screen.getByRole('radiogroup', { name: 'Room' })).getAllByRole('radio');
    expect(chips.map((chip) => chip.closest('label')!.textContent)).toEqual([
      'No room',
      ...sampleRooms.map((r) => r.name),
    ]);
    expect(screen.getByRole('radio', { name: 'No room' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: 'Fernie', speciesLabel: 'Boston fern', roomId: null }]);
  });

  it('does not send anything while the nickname or species is empty', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await user.click(await screen.findByRole('button', { name: 'Add to my plants' }));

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

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not add the plant');
    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('Fernie');

    failing = false;
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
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

    expect(await screen.findByRole('radio', { name: 'Office' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'No room' })).not.toBeChecked();
    expect(screen.queryByLabelText('New room name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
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

    expect(await screen.findByRole('radio', { name: 'Office' })).toBeChecked();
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

const UPLOAD_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f';
const STORAGE = 'https://rootine-photos.s3.eu-central-1.amazonaws.com/';

// A fake photo storage: POST /api/photo-uploads hands out permission, and the storage address
// accepts the file. 'permissions' and 'stored' count the calls; refuse makes the API answer 429.
function fakePhotoUpload({ refuse = false } = {}) {
  const calls = { permissions: 0, stored: 0 };
  server.use(
    http.post('/api/photo-uploads', () => {
      calls.permissions++;
      if (refuse) return HttpResponse.json({ message: "You've reached today's photo upload limit." }, { status: 429 });
      return HttpResponse.json({ uploadId: UPLOAD_ID, url: STORAGE, fields: { key: 'pending/u/x.jpg' } }, { status: 201 });
    }),
    http.post(STORAGE, () => (calls.stored++, new HttpResponse(null, { status: 204 }))),
  );
  return calls;
}

const identifiedAs = (name: string) =>
  server.use(
    http.post('/api/plants/identify', () =>
      HttpResponse.json({ isPlant: true, candidates: [{ commonName: name, scientificName: null, confidence: 0.9 }], note: null }),
    ),
  );

// Picks a photo and chooses the candidate: the form now holds the photo.
async function identify(user: ReturnType<typeof userEvent.setup>, name: string) {
  identifiedAs(name);
  await user.upload(await screen.findByLabelText('Photo to identify'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
  await user.click(await screen.findByRole('button', { name: new RegExp(name) }));
}

describe('AddPlantPage: identify from photo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pre-fills only the Species field with the chosen candidate; nothing is saved until Add', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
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
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ nickname: 'Monty', speciesLabel: 'Swiss cheese plant' });
  });
});

describe('AddPlantPage: saving the photo with the plant', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubUrls = () =>
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));

  it('shows the identified photo as the one that will be saved', async () => {
    stubUrls();
    const user = userEvent.setup();
    renderAdd();

    await identify(user, 'Swiss cheese plant');

    expect(screen.getByAltText('Photo to save with your plant')).toBeVisible();
    expect(screen.getByText('This photo will be saved with your plant.')).toBeVisible();
  });

  it('uploads the photo only when the plant is added, then sends the upload id with the plant', async () => {
    stubUrls();
    const bodies = fakeCreatePlant();
    const calls = fakePhotoUpload();
    const user = userEvent.setup();
    renderAdd();
    await identify(user, 'Swiss cheese plant');
    expect(calls).toEqual({ permissions: 0, stored: 0 }); // identifying alone stores nothing

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(calls).toEqual({ permissions: 1, stored: 1 });
    expect(bodies).toEqual([{ nickname: null, speciesLabel: 'Swiss cheese plant', roomId: null, photoUpload: UPLOAD_ID }]);
  });

  it('"Don\'t save the photo" adds the plant without uploading anything', async () => {
    stubUrls();
    const bodies = fakeCreatePlant();
    const calls = fakePhotoUpload();
    const user = userEvent.setup();
    renderAdd();
    await identify(user, 'Swiss cheese plant');

    await user.click(screen.getByRole('button', { name: "Don't save the photo" }));
    expect(screen.queryByAltText('Photo to save with your plant')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(calls).toEqual({ permissions: 0, stored: 0 });
    expect(bodies[0]).not.toHaveProperty('photoUpload');
  });

  it('does not touch photo storage for a plant added by hand', async () => {
    const bodies = fakeCreatePlant();
    const calls = fakePhotoUpload();
    const user = userEvent.setup();
    renderAdd();

    await fill(user, 'Fernie', 'Boston fern');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(calls).toEqual({ permissions: 0, stored: 0 });
    expect(bodies[0]).not.toHaveProperty('photoUpload');
  });

  it('when the photo cannot be saved it says why, does not add the plant, and lets the user go on without the photo', async () => {
    stubUrls();
    const bodies = fakeCreatePlant();
    fakePhotoUpload({ refuse: true });
    const user = userEvent.setup();
    renderAdd();
    await identify(user, 'Swiss cheese plant');

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("You've reached today's photo upload limit.");
    expect(bodies).toEqual([]);
    expect(screen.queryByText('Plant page')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to my plants' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: "Don't save the photo" }));
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toHaveProperty('photoUpload');
  });

  it('a failed save does not upload the photo again on retry, and uses the same upload', async () => {
    stubUrls();
    const bodies: Record<string, unknown>[] = [];
    let attempts = 0;
    server.use(
      http.post('/api/plants', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        bodies.push(body);
        if (++attempts === 1) return HttpResponse.json({ message: 'boom' }, { status: 500 });
        return HttpResponse.json({ plant: makePlant({ id: 'p-new', ...body }) }, { status: 201 });
      }),
    );
    const calls = fakePhotoUpload();
    const user = userEvent.setup();
    renderAdd();
    await identify(user, 'Swiss cheese plant');

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    expect(await screen.findByText('Could not add the plant. Please try again.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(calls).toEqual({ permissions: 1, stored: 1 });
    expect(bodies.map((b) => b.photoUpload)).toEqual([UPLOAD_ID, UPLOAD_ID]);
  });

  it('uploads the photo again when the API refused the upload (it cannot be reused)', async () => {
    stubUrls();
    let attempts = 0;
    server.use(
      http.post('/api/plants', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        if (++attempts === 1) return HttpResponse.json({ message: 'Photo upload not found' }, { status: 404 });
        return HttpResponse.json({ plant: makePlant({ id: 'p-new', ...body }) }, { status: 201 });
      }),
    );
    const calls = fakePhotoUpload();
    const user = userEvent.setup();
    renderAdd();
    await identify(user, 'Swiss cheese plant');

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Could not add the plant. Please try again.');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(calls).toEqual({ permissions: 2, stored: 2 });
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
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));

    expect(await screen.findByText('Plant page')).toBeVisible();
    expect(bodies).toEqual([{ nickname: null, speciesLabel: 'Boston fern', roomId: null }]);
  });
});
