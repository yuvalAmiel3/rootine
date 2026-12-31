import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router';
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

// Lets a test act like the browser's Back button or the back gesture, and see the location.
let navigateFromOutside: NavigateFunction = () => {};
let currentLocation: ReturnType<typeof useLocation> | undefined;
function RouterProbe() {
  navigateFromOutside = useNavigate();
  currentLocation = useLocation();
  return null;
}
const renderWithPhoto = (photoUrl: string | null = '/p.jpg') => {
  server.use(
    http.get('/api/plants/:id', () =>
      HttpResponse.json({ plant: makePlant({ nickname: 'Monty', speciesLabel: 'Monstera', photoUrl }) }),
    ),
  );
  return renderWithClient(
    <>
      <RouterProbe />
      <Routes>
        <Route path="/plants/:id" element={<PlantDetailPage />} />
      </Routes>
    </>,
    { route: '/plants/plant-1' },
  );
};
const viewer = () => screen.queryByRole('dialog', { name: 'Photo of Monty' });

describe('PlantDetailPage photo card', () => {
  it('is a rounded card 300px tall, and the name is above it', async () => {
    renderWithPhoto();
    const photo = await screen.findByRole('img', { name: 'Monty, Monstera' });

    expect(photo).toHaveClass('h-75', 'w-full', 'rounded-card', 'object-cover');
    const name = screen.getByRole('heading', { name: 'Monty' });
    expect(name.compareDocumentPosition(photo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is the leaf tile, the same size, for a plant without a photo, and has nothing to open', async () => {
    renderWithPhoto(null);
    await screen.findByRole('heading', { name: 'Monty' });

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View photo full screen' })).not.toBeInTheDocument();
    expect(document.querySelector('.h-75.rounded-card')).toBeInTheDocument();
  });
});

describe('PlantDetailPage full-screen photo', () => {
  it('opens from the photo as a dialog named after the plant, with the whole photo uncropped on black', async () => {
    renderWithPhoto();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'View photo full screen' }));

    const dialog = await screen.findByRole('dialog', { name: 'Photo of Monty' });
    const big = dialog.querySelector('img')!;
    expect(big).toHaveAttribute('src', '/p.jpg');
    expect(big).toHaveClass('object-contain', 'size-full'); // all of it, never cropped
    expect(big).not.toHaveClass('object-cover');
    expect(dialog).toHaveClass('fixed', 'inset-0', 'bg-black');
    expect(within(dialog).getByRole('button', { name: 'Close photo' })).toBeVisible();
  });

  it('also opens for a stock image (the plant has a photo address)', async () => {
    renderWithPhoto('/demo/monstera.jpg');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'View photo full screen' }));

    expect(await screen.findByRole('dialog', { name: 'Photo of Monty' })).toBeVisible();
  });

  it('closes with the close button, and focus goes back to the photo', async () => {
    renderWithPhoto();
    const user = userEvent.setup();
    const trigger = await screen.findByRole('button', { name: 'View photo full screen' });
    await user.click(trigger);

    await user.click(await screen.findByRole('button', { name: 'Close photo' }));

    await waitFor(() => expect(viewer()).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'View photo full screen' })).toHaveFocus();
  });

  it('closes with Escape, and focus goes back to the photo', async () => {
    renderWithPhoto();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View photo full screen' }));
    await screen.findByRole('dialog', { name: 'Photo of Monty' });

    await user.keyboard('{Escape}');

    await waitFor(() => expect(viewer()).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'View photo full screen' })).toHaveFocus();
  });

  it('closes with the back gesture or Back button, and stays on the plant page', async () => {
    renderWithPhoto();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View photo full screen' }));
    await screen.findByRole('dialog', { name: 'Photo of Monty' });
    expect(currentLocation!.pathname).toBe('/plants/plant-1');

    act(() => void navigateFromOutside(-1));

    await waitFor(() => expect(viewer()).not.toBeInTheDocument());
    expect(currentLocation!.pathname).toBe('/plants/plant-1'); // Back closed the photo, it did not leave the plant
    expect(screen.getByRole('heading', { name: 'Monty' })).toBeVisible();
  });

  it('is its own history entry, which the close button takes back, so the history does not fill up', async () => {
    renderWithPhoto();
    const user = userEvent.setup();
    const before = currentLocation!.key;
    await user.click(await screen.findByRole('button', { name: 'View photo full screen' }));
    await screen.findByRole('dialog', { name: 'Photo of Monty' });
    expect(currentLocation!.state).toEqual({ photo: true });
    expect(currentLocation!.key).not.toBe(before);

    await user.click(screen.getByRole('button', { name: 'Close photo' }));

    await waitFor(() => expect(currentLocation!.state).toBeNull());
    expect(currentLocation!.key).toBe(before); // stepped back to the same entry, not pushed another
  });
});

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

const scan = (status: 'healthy' | 'symptom' | 'unclear', symptoms: ('yellowing_lower_leaves' | 'drooping')[] = []) => ({
  analysisId: 'scan-1',
  status,
  symptoms,
  note: null,
});
const takenNow = new Date().toISOString();
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600_000).toISOString();
const serveHistory = (body: object) => server.use(http.get('/api/plants/:id/history', () => HttpResponse.json(body)));
const noCompare = { compare: null };

describe('PlantDetailPage condition', () => {
  it('says "Recovered within 3 weeks" and "Looking healthy again.", and links to the full history', async () => {
    serveHistory({
      items: [
        { photo: { id: 'b', url: '/b.jpg', takenAt: takenNow }, scan: scan('healthy') },
        { photo: { id: 'a', url: '/a.jpg', takenAt: daysAgo(21) }, scan: scan('symptom', ['yellowing_lower_leaves']) },
      ],
      status: 'recovered',
      recovery: { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['yellowing_lower_leaves'], days: 21 },
      ...noCompare,
    });
    renderDetail('/plants/p-monty');

    const card = await screen.findByRole('region', { name: 'Condition' });
    expect(within(card).getByText('Recovered within 3 weeks')).toBeVisible();
    expect(within(card).getByText("Monty's looking healthy again.")).toBeVisible();
    expect(card).not.toHaveTextContent(/gone|yellow/i); // about the plant, not the leaves
    expect(screen.getByRole('link', { name: 'Full history' })).toHaveAttribute('href', '/plants/p-monty/history');
  });

  it('says "Looking better", with no claim of a recovery', async () => {
    serveHistory({
      items: [
        { photo: { id: 'b', url: '/b.jpg', takenAt: takenNow }, scan: scan('healthy') },
        { photo: { id: 'a', url: '/a.jpg', takenAt: daysAgo(2) }, scan: scan('symptom', ['drooping']) },
      ],
      status: 'looking_better',
      recovery: null,
      confirmAfter: daysAgo(-5),
      ...noCompare,
    });
    renderDetail('/plants/p-monty');

    const card = await screen.findByRole('region', { name: 'Condition' });
    expect(within(card).getByText('Looking better')).toBeVisible();
    expect(within(card).getByText('Take another photo in a few days to be sure.')).toBeVisible();
    expect(card).not.toHaveTextContent(/recovered/i);
    expect(card.querySelector('.lucide-eye')).toBeInTheDocument();
  });

  it('says "Needs a look" with what was spotted', async () => {
    serveHistory({
      items: [{ photo: { id: 'a', url: '/a.jpg', takenAt: takenNow }, scan: scan('symptom', ['drooping']) }],
      status: 'needs_a_look',
      recovery: null,
      ...noCompare,
    });
    renderDetail('/plants/p-monty');

    const card = await screen.findByRole('region', { name: 'Condition' });
    expect(within(card).getByText('Needs a look')).toBeVisible();
    expect(within(card).getByText('Drooping leaves spotted')).toBeVisible();
  });

  it('shows what the newest scan found on the photo, with how long ago', async () => {
    serveHistory({ items: [{ photo: { id: 'a', url: '/a.jpg', takenAt: takenNow }, scan: scan('healthy') }], status: 'first_photo', recovery: null, ...noCompare });
    renderDetail('/plants/p-monty');

    expect(await screen.findByText('No problems spotted · today')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Condition' })).not.toBeInTheDocument(); // a first photo: nothing more to say
  });

  it('shows no pill for a photo with no scan, but still links to the history', async () => {
    serveHistory({ items: [{ photo: { id: 'a', url: '/a.jpg', takenAt: takenNow }, scan: null }], status: 'first_photo', recovery: null, ...noCompare });
    renderDetail('/plants/p-monty');

    expect(await screen.findByRole('link', { name: 'Full history' })).toBeVisible();
    expect(screen.queryByText(/ · today/)).not.toBeInTheDocument();
  });

  it('has no history link and no card for a plant with no photos', async () => {
    renderDetail('/plants/p-monty');
    await screen.findByRole('heading', { name: 'Monty' });

    expect(screen.queryByRole('link', { name: 'Full history' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Condition' })).not.toBeInTheDocument();
  });

  it('still shows the plant when the history cannot be loaded', async () => {
    server.use(http.get('/api/plants/:id/history', () => HttpResponse.json({ message: 'x' }, { status: 500 })));
    renderDetail('/plants/p-monty');

    expect(await screen.findByRole('heading', { name: 'Monty' })).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('PlantDetailPage condition card', () => {
  it('links to the history page', async () => {
    serveHistory({
      items: [{ photo: { id: 'a', url: '/a.jpg', takenAt: takenNow }, scan: scan('symptom', ['drooping']) }],
      status: 'needs_a_look',
      recovery: null,
      ...noCompare,
    });
    renderDetail('/plants/p-monty');

    const link = await screen.findByRole('link', { name: /Needs a look.*See the history/ });
    expect(link).toHaveAttribute('href', '/plants/p-monty/history');
  });
});
