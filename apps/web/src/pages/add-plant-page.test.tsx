import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bedroom, healthyCondition, makePlant, makeRoom, sampleRooms, symptomCondition } from '@/test/fixtures';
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
      HttpResponse.json({ isPlant: true, candidates: [{ commonName: name, scientificName: null, confidence: 0.9 }], note: null, condition: healthyCondition }),
    ),
  );

// Picks a photo: the result sheet opens with the match, and the form holds the photo.
async function identify(user: ReturnType<typeof userEvent.setup>, name: string) {
  identifiedAs(name);
  await user.upload(await screen.findByLabelText('Photo to identify'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
  await screen.findByRole('heading', { name });
}

describe('AddPlantPage: identify from photo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens the result sheet with the best match as the species; nothing is saved until Add', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    identifiedAs('Swiss cheese plant');
    const user = userEvent.setup();
    renderAdd();

    await user.upload(await screen.findByLabelText('Photo to identify'), new File(['x'], 'p.jpg', { type: 'image/jpeg' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' })).toBeVisible();
    expect(screen.queryByLabelText('Species')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Give it a name (optional)')).toHaveValue('');
    expect(bodies).toHaveLength(0);

    await user.type(screen.getByLabelText('Give it a name (optional)'), 'Monty');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ nickname: 'Monty', speciesLabel: 'Swiss cheese plant' });
  });
});

type Match = { commonName: string; scientificName: string | null; confidence: number };
const photoFile = () => new File(['x'], 'p.jpg', { type: 'image/jpeg' });
const answerWith = (...candidates: Match[]) =>
  server.use(http.post('/api/plants/identify', () => HttpResponse.json({ isPlant: true, candidates, note: null, condition: healthyCondition })));
const swiss: Match = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.92 };
const pothos: Match = { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.55 };
const fern: Match = { commonName: 'Boston fern', scientificName: null, confidence: 0.3 };

describe('AddPlantPage: the identify result sheet', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubUrls = () =>
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
  async function openSheet(...candidates: Match[]) {
    stubUrls();
    answerWith(...candidates);
    const user = userEvent.setup();
    renderAdd();
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: candidates[0]!.commonName });
    return user;
  }

  it('shows the photo, the match pill, the names, the fields and the button; the page heading steps aside', async () => {
    await openSheet(swiss, pothos, fern);

    expect(screen.getByAltText('Your photo')).toHaveAttribute('src', 'blob:p');
    expect(screen.getByText('Very likely a match')).toBeVisible();
    expect(screen.queryByText('Your pick')).not.toBeInTheDocument(); // the model chose, not the user
    expect(screen.getByText('Monstera deliciosa')).toBeVisible();
    expect(screen.getByRole('radiogroup', { name: 'Room' })).toBeVisible();
    expect(screen.getByRole('button', { name: '+ New room' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add to my plants' })).toBeVisible();
    expect(screen.getByText('This photo will be saved with your plant.')).toBeVisible();
    // One h1, and it is the plant's name; no "Add a plant" heading, no species box.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Add a plant' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Identify from photo' })).not.toBeInTheDocument();
  });

  it('shows what the photo shows about health, and keeps it when another match is chosen', async () => {
    stubUrls();
    server.use(
      http.post('/api/plants/identify', () =>
        HttpResponse.json({ isPlant: true, candidates: [swiss, pothos], note: null, condition: symptomCondition }),
      ),
    );
    const user = userEvent.setup();
    renderAdd();
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    expect(screen.getByRole('region', { name: 'Yellow leaves spotted' })).toBeVisible();
    expect(screen.getByText('Very likely a match')).toHaveClass('bg-ok-soft');

    await user.click(screen.getByRole('button', { name: 'Not it? See 1 other match' }));
    await user.click(screen.getByRole('button', { name: /Golden pothos/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Golden pothos' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Yellow leaves spotted' })).toBeVisible(); // it is about the photo
  });

  it('a healthy photo shows the green pill on the sheet', async () => {
    await openSheet(swiss);
    expect(screen.getByText('No problems spotted')).toBeVisible();
  });

  it('"Not it?" lists the other matches, with confidence words and no percentages, and picking one swaps it in', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await openSheet(swiss, pothos, fern);
    expect(screen.queryByRole('group', { name: 'Other matches' })).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Not it? See 2 other matches' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const group = screen.getByRole('group', { name: 'Other matches' });
    expect(group).toHaveTextContent('Golden pothos');
    expect(group).toHaveTextContent('Epipremnum aureum');
    expect(group).toHaveTextContent('Likely');
    expect(group).toHaveTextContent('Boston fern');
    expect(group).toHaveTextContent('Possible');
    expect(group).not.toHaveTextContent('%');
    expect(group).not.toHaveTextContent('Swiss cheese plant'); // the current match is not listed

    await user.click(within(group).getByRole('button', { name: /Golden pothos/ }));

    expect(screen.getByRole('heading', { level: 1, name: 'Golden pothos' })).toBeVisible();
    // The user chose it, so the pill does not rate it: "Your pick", neutral.
    expect(screen.getByText('Your pick')).toHaveClass('bg-accent');
    expect(screen.queryByText('Likely a match')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Other matches' })).not.toBeInTheDocument(); // closes after a pick
    // The old best match moved into the list.
    await user.click(screen.getByRole('button', { name: 'Not it? See 2 other matches' }));
    expect(screen.getByRole('group', { name: 'Other matches' })).toHaveTextContent('Swiss cheese plant');

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ speciesLabel: 'Golden pothos' });
  });

  it('with a single match the link goes straight to typing the species', async () => {
    const user = await openSheet(swiss);

    expect(screen.queryByRole('button', { name: /other match/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Not it? I'll type it" }));

    expect(screen.getByRole('heading', { name: 'Add a plant' })).toBeVisible();
    expect(screen.getByLabelText('Species')).toHaveValue('');
  });

  it('"None of these" goes back to the plain form, keeps the photo to save and what was typed, and does not open the picker again', async () => {
    stubUrls();
    answerWith(swiss, pothos);
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    const user = userEvent.setup();
    renderWithClient(
      <Routes>
        <Route path="/plants/new" element={<AddPlantPage />} />
        <Route path="/plants/:id" element={<p>Plant page</p>} />
      </Routes>,
      { route: { pathname: '/plants/new', state: { identify: true } } },
    );
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1)); // the one from the nav button
    await user.type(screen.getByLabelText('Give it a name (optional)'), 'Monty');

    await user.click(screen.getByRole('button', { name: 'Not it? See 1 other match' }));
    await user.click(screen.getByRole('button', { name: "None of these, I'll type it" }));

    expect(screen.getByRole('heading', { name: 'Add a plant' })).toBeVisible();
    expect(screen.getByLabelText('Species')).toHaveValue('');
    expect(screen.getByLabelText('Nickname (optional)')).toHaveValue('Monty');
    expect(screen.getByText('This photo will be saved with your plant.')).toBeVisible();
    expect(click).toHaveBeenCalledTimes(1); // the plain form came back, the picker did not open again

    await user.type(screen.getByLabelText('Species'), 'Cactus');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ nickname: 'Monty', speciesLabel: 'Cactus', photoUpload: UPLOAD_ID });
    click.mockRestore();
  });

  it('the room chips work in the sheet, including "+ New room"', async () => {
    const bodies = fakeCreatePlant();
    const rooms = [...sampleRooms];
    server.use(
      http.get('/api/rooms', () => HttpResponse.json({ items: rooms })),
      http.post('/api/rooms', async ({ request }) => {
        const { name } = (await request.json()) as { name: string };
        const room = makeRoom({ id: '99999999-9999-4999-8999-999999999999', name, plantCount: 0 });
        rooms.push(room);
        return HttpResponse.json({ room }, { status: 201 });
      }),
    );
    fakePhotoUpload();
    const user = await openSheet(swiss);

    await user.click(await screen.findByRole('radio', { name: 'Bedroom' }));
    expect(screen.getByRole('radio', { name: 'Bedroom' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Office');
    await user.click(screen.getByRole('button', { name: 'Add room' }));
    expect(await screen.findByRole('radio', { name: 'Office' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ roomId: '99999999-9999-4999-8999-999999999999' });
  });

  it('keeps a bar with the name on top once the title has scrolled away, and removes it when it is back', async () => {
    let notify: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    await openSheet(swiss);
    expect(screen.queryByTestId('mini-header')).not.toBeInTheDocument();

    act(() =>
      notify([{ isIntersecting: false, boundingClientRect: { top: -20 } } as IntersectionObserverEntry], {} as IntersectionObserver),
    );
    const bar = await screen.findByTestId('mini-header');
    expect(bar).toHaveTextContent('Swiss cheese plant');
    expect(bar).toHaveTextContent('Monstera deliciosa');
    expect(bar).toHaveClass('bg-card'); // solid, nothing shows through

    act(() =>
      notify([{ isIntersecting: true, boundingClientRect: { top: 300 } } as IntersectionObserverEntry], {} as IntersectionObserver),
    );
    expect(screen.queryByTestId('mini-header')).not.toBeInTheDocument();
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

    expect(screen.getByAltText('Your photo')).toBeVisible();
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
    expect(screen.queryByText('This photo will be saved with your plant.')).not.toBeInTheDocument();
    expect(screen.getByText('Your photo will not be saved.')).toBeVisible();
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

describe('Home "Scan a plant" button (empty state)', () => {
  it('opens the add form', async () => {
    server.use(http.get('/api/plants', () => HttpResponse.json({ items: [] })));
    const user = userEvent.setup();
    renderWithClient(
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/plants/new" element={<AddPlantPage />} />
      </Routes>,
    );

    await user.click(await screen.findByRole('link', { name: 'Scan a plant' }));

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

// When the app should not choose: a weak best match, or the top two close together.
describe('AddPlantPage: "Which one is it?"', () => {
  afterEach(() => vi.unstubAllGlobals());
  const dragon: Match = { commonName: 'Madagascar dragon tree', scientificName: 'Dracaena marginata', confidence: 0.62 };
  const corn: Match = { commonName: 'Corn plant', scientificName: 'Dracaena fragrans', confidence: 0.55 };
  const ti: Match = { commonName: 'Ti plant', scientificName: 'Cordyline fruticosa', confidence: 0.2 };

  async function openPicker(...candidates: Match[]) {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
    answerWith(...candidates);
    const user = userEvent.setup();
    renderAdd();
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: 'Which one is it?' });
    return user;
  }

  it.each([
    ['the best match is under 0.5', [{ ...swiss, confidence: 0.4 }, { ...pothos, confidence: 0.1 }]],
    ['the second is within 0.1 of the first', [dragon, corn, ti]],
  ])('opens when %s: the candidates, nothing chosen, and the button disabled', async (_why, candidates) => {
    await openPicker(...candidates);

    const group = screen.getByRole('radiogroup', { name: 'Possible matches' });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(candidates.length);
    radios.forEach((radio) => expect(radio).not.toBeChecked());
    expect(within(group).getByText(candidates[0]!.commonName)).toBeVisible();
    expect(within(group).getByText(candidates[0]!.scientificName!)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Pick one to continue' })).toBeDisabled();
    expect(screen.getByRole('button', { name: "None of these, I'll type it" })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add to my plants' })).not.toBeInTheDocument();
    expect(screen.queryByText(/a match$/)).not.toBeInTheDocument(); // no pill for a match that is not chosen
  });

  it('does not open when the best match is clear', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
    answerWith(swiss, pothos, fern);
    const user = userEvent.setup();
    renderAdd();
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());

    expect(await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Which one is it?' })).not.toBeInTheDocument();
  });

  it('picking one enables the button; Continue opens the result sheet with that match, and Add saves it', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await openPicker(dragon, corn, ti);

    await user.click(screen.getByRole('radio', { name: /Corn plant/ }));
    expect(screen.getByRole('radio', { name: /Corn plant/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Madagascar/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Corn plant' })).toBeVisible();
    // The user chose it: a neutral "Your pick", not the model's green "Likely a match" (0.55 would be green).
    expect(screen.getByText('Your pick')).toHaveClass('bg-accent', 'text-accent-foreground');
    expect(screen.getByText('Your pick')).not.toHaveClass('bg-ok-soft');
    expect(screen.queryByText(/a match$/)).not.toBeInTheDocument();
    // The other two are still offered, as on any result sheet.
    await user.click(screen.getByRole('button', { name: 'Not it? See 2 other matches' }));
    expect(screen.getByRole('group', { name: 'Other matches' })).toHaveTextContent('Madagascar dragon tree');

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ speciesLabel: 'Corn plant' });
  });

  it('the species is empty until a pick: "None of these" shows an empty species box that must be filled', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload(); // the photo is kept: it is saved with the plant
    const user = await openPicker(dragon, corn, ti);

    await user.click(screen.getByRole('button', { name: "None of these, I'll type it" }));

    expect(await screen.findByRole('heading', { name: 'Add a plant' })).toBeVisible();
    expect(screen.getByLabelText('Species')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    expect(bodies).toHaveLength(0); // no species, no plant

    await user.type(screen.getByLabelText('Species'), 'Dracaena');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
    expect(bodies[0]).toMatchObject({ speciesLabel: 'Dracaena' });
  });
});

describe('AddPlantPage: linking the scan to the plant (analysis)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ANALYSIS = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11';
  const OTHER_ANALYSIS = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
  const stubUrls = () => vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:p', revokeObjectURL: () => {} }));
  // Answers a scan with the id of the saved analysis (none when the id is left out: saving it failed).
  const scanAnswer = (analysisId: string | undefined, ...candidates: Match[]) =>
    server.use(
      http.post('/api/plants/identify', () =>
        HttpResponse.json({ isPlant: true, candidates, note: null, condition: healthyCondition, ...(analysisId && { analysisId }) }),
      ),
    );
  async function scan(analysisId: string | undefined, ...candidates: Match[]) {
    stubUrls();
    scanAnswer(analysisId, ...candidates);
    const user = userEvent.setup();
    renderAdd();
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    return user;
  }
  const add = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');
  };

  it('sends the id and index 0 when the best match is added as it is', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss, pothos, fern);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Swiss cheese plant', analysis: { id: ANALYSIS, chosenIndex: 0 } });
  });

  it('sends the index of the match picked with "Not it?"', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss, pothos, fern);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await user.click(screen.getByRole('button', { name: 'Not it? See 2 other matches' }));
    await user.click(within(screen.getByRole('group', { name: 'Other matches' })).getByRole('button', { name: /Boston fern/ }));
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Boston fern', analysis: { id: ANALYSIS, chosenIndex: 2 } });
  });

  it('sends the index of the match picked in "Which one is it?"', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const dragon: Match = { commonName: 'Madagascar dragon tree', scientificName: 'Dracaena marginata', confidence: 0.62 };
    const corn: Match = { commonName: 'Corn plant', scientificName: 'Dracaena fragrans', confidence: 0.55 };
    const user = await scan(ANALYSIS, dragon, corn);
    await screen.findByRole('heading', { level: 1, name: 'Which one is it?' });

    await user.click(screen.getByRole('radio', { name: /Corn plant/ }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { level: 1, name: 'Corn plant' });
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Corn plant', analysis: { id: ANALYSIS, chosenIndex: 1 } });
  });

  it('sends the id with chosenIndex null when the user typed the species instead of picking', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await user.click(screen.getByRole('button', { name: "Not it? I'll type it" }));
    await user.type(await screen.findByLabelText('Species'), 'Monstera');
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Monstera', analysis: { id: ANALYSIS, chosenIndex: null } });
  });

  it('sends chosenIndex null when the typed species happens to be the name of a candidate', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await user.click(screen.getByRole('button', { name: "Not it? I'll type it" }));
    await user.type(await screen.findByLabelText('Species'), 'Swiss cheese plant');
    await add(user);

    expect(bodies[0]).toMatchObject({ analysis: { id: ANALYSIS, chosenIndex: null } }); // typed, not picked
  });

  it('sends the id with chosenIndex null for a plant the model saw but could not name, when the user types it', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS); // no candidates
    await screen.findByRole('dialog', { name: 'We can see a plant, but not which one' });

    await user.click(screen.getByRole('button', { name: 'Type the species instead' }));
    await user.type(await screen.findByLabelText('Species'), 'Some fern');
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Some fern', analysis: { id: ANALYSIS, chosenIndex: null } });
  });

  it('sends the id with chosenIndex null after "None of these" in "Which one is it?"', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const dragon: Match = { commonName: 'Madagascar dragon tree', scientificName: 'Dracaena marginata', confidence: 0.62 };
    const corn: Match = { commonName: 'Corn plant', scientificName: 'Dracaena fragrans', confidence: 0.55 };
    const user = await scan(ANALYSIS, dragon, corn);
    await screen.findByRole('heading', { level: 1, name: 'Which one is it?' });

    await user.click(screen.getByRole('button', { name: "None of these, I'll type it" }));
    await user.type(await screen.findByLabelText('Species'), 'Ti plant');
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Ti plant', analysis: { id: ANALYSIS, chosenIndex: null } });
  });

  it('sends no analysis when the scan gave no id (saving it failed)', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(undefined, swiss, pothos);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await add(user);

    expect(bodies[0]).not.toHaveProperty('analysis');
    expect(bodies).toEqual([{ nickname: null, speciesLabel: 'Swiss cheese plant', roomId: null, photoUpload: UPLOAD_ID }]);
  });

  it('sends no analysis for a plant added by hand, with no scan', async () => {
    const bodies = fakeCreatePlant();
    const user = userEvent.setup();
    renderAdd();

    await fill(user, 'Fernie', 'Boston fern');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');

    expect(bodies[0]).not.toHaveProperty('analysis');
  });

  it('uses the id of the latest scan, and none when the latest scan has none (never the id of the first photo)', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });
    await user.click(screen.getByRole('button', { name: "Not it? I'll type it" }));

    // A second photo, whose analysis could not be saved.
    scanAnswer(undefined, pothos);
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: 'Golden pothos' });
    await add(user);

    expect(bodies[0]).toMatchObject({ speciesLabel: 'Golden pothos' });
    expect(bodies[0]).not.toHaveProperty('analysis');
  });

  it('uses the id of the second photo when it has one', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });
    await user.click(screen.getByRole('button', { name: "Not it? I'll type it" }));

    scanAnswer(OTHER_ANALYSIS, pothos);
    await user.upload(await screen.findByLabelText('Photo to identify'), photoFile());
    await screen.findByRole('heading', { level: 1, name: 'Golden pothos' });
    await add(user);

    expect(bodies[0]).toMatchObject({ analysis: { id: OTHER_ANALYSIS, chosenIndex: 0 } });
  });

  it('still sends the id when the photo is not saved (the server links only a saved photo and ignores it otherwise)', async () => {
    const bodies = fakeCreatePlant();
    fakePhotoUpload();
    const user = await scan(ANALYSIS, swiss, pothos);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await user.click(screen.getByRole('button', { name: "Don't save the photo" }));
    await add(user);

    expect(bodies[0]).not.toHaveProperty('photoUpload');
    expect(bodies[0]).toMatchObject({ analysis: { id: ANALYSIS, chosenIndex: 0 } });
  });

  it('keeps the same analysis on a retry after the add failed', async () => {
    fakePhotoUpload();
    const bodies: Record<string, unknown>[] = [];
    let first = true;
    server.use(
      http.post('/api/plants', async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        if (first) {
          first = false;
          return HttpResponse.json({ message: 'down' }, { status: 500 });
        }
        return HttpResponse.json({ plant: makePlant({ id: 'p-new' }) }, { status: 201 });
      }),
    );
    const user = await scan(ANALYSIS, swiss, pothos);
    await screen.findByRole('heading', { level: 1, name: 'Swiss cheese plant' });

    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Could not add the plant. Please try again.');
    await user.click(screen.getByRole('button', { name: 'Add to my plants' }));
    await screen.findByText('Plant page');

    expect(bodies.map((body) => body.analysis)).toEqual([
      { id: ANALYSIS, chosenIndex: 0 },
      { id: ANALYSIS, chosenIndex: 0 },
    ]);
  });
});
