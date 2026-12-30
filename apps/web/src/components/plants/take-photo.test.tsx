import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { UnreadableImageError } from '@/lib/resize-image';
import { PlantDetailPage } from '@/pages/plant-detail-page';
import { PlantHistoryPage } from '@/pages/plant-history-page';
import { healthyCondition } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';

const resize = vi.hoisted(() => vi.fn());
const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/resize-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/resize-image')>()),
  resizeImage: resize,
}));
vi.mock('@/lib/photos-api', () => ({ uploadPhoto: upload }));

const ANALYSIS = '11111111-1111-4111-8111-111111111111';
const UPLOAD = '22222222-2222-4222-8222-222222222222';
const scanAnswer = { isPlant: true, candidates: [], note: null, condition: healthyCondition, analysisId: ANALYSIS };
const takenAt = '2026-12-09T12:00:00.000Z';
const entry = (id: string) => ({ photo: { id, url: `/${id}.jpg`, takenAt }, scan: null });

// The server's side: the photos the plant has, newest first, and what was asked of it.
let photos: ReturnType<typeof entry>[];
let added: unknown[];
let scans: number;

const scanWith = (body: object, status = 200) =>
  server.use(
    http.post('/api/plants/identify', () => {
      scans++;
      return HttpResponse.json(body, { status });
    }),
  );

beforeEach(() => {
  photos = [entry('old')];
  added = [];
  scans = 0;
  resize.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  upload.mockReset().mockResolvedValue(UPLOAD);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
  server.use(
    http.get('/api/plants/:id/history', () =>
      HttpResponse.json({ items: photos, status: 'first_photo', recovery: null, compare: null }),
    ),
    http.post('/api/plants/:id/photos', async ({ request }) => {
      added.push(await request.json());
      photos = [entry('new'), ...photos];
      return HttpResponse.json(
        { photo: { id: 'new', plantId: 'p-monty', url: '/new.jpg', source: 'diary', takenAt, createdAt: takenAt } },
        { status: 201 },
      );
    }),
  );
  scanWith(scanAnswer);
});
afterEach(() => vi.unstubAllGlobals());

const renderAt = (route: string) =>
  renderWithClient(
    <Routes>
      <Route path="/plants/:id" element={<PlantDetailPage />} />
      <Route path="/plants/:id/history" element={<PlantHistoryPage />} />
    </Routes>,
    { route },
  );

const openSheet = async () => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Take a new photo' }));
  return { user, sheet: await screen.findByRole('dialog', { name: 'Take a new photo' }) };
};
const choose = async (from = 'library') => {
  const user = userEvent.setup();
  const input = document.querySelector<HTMLInputElement>(`input[aria-label="New photo from the ${from}"]`)!;
  await user.upload(input, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
  return user;
};
const onPlantPage = async () => {
  renderAt('/plants/p-monty');
  await screen.findByRole('link', { name: 'Full history' });
};
const onHistory = () => screen.findByRole('list', { name: 'History' });
const note = () => screen.queryByText("We couldn't read this photo this time. It's saved.");

describe('the sheet', () => {
  it('shows the last photo, and offers the camera or the library', async () => {
    await onPlantPage();
    const { sheet } = await openSheet();

    expect(within(sheet).getByRole('img', { name: 'Your last photo' })).toHaveAttribute('src', '/old.jpg');
    expect(sheet).toHaveTextContent('Try to match your last photo');
    expect(within(sheet).getByRole('button', { name: 'Camera' })).toBeVisible();
    expect(within(sheet).getByRole('button', { name: 'Library' })).toBeVisible();
    expect(document.querySelector('input[aria-label="New photo from the camera"]')).toHaveAttribute('capture', 'environment');
    expect(document.querySelector('input[aria-label="New photo from the library"]')).not.toHaveAttribute('capture');
  });

  it('has no thumbnail for a plant with no photos', async () => {
    photos = [];
    renderAt('/plants/p-monty');
    const { sheet } = await openSheet();

    expect(within(sheet).queryByRole('img')).not.toBeInTheDocument();
    expect(sheet).not.toHaveTextContent('match');
  });
});

describe('sending a photo', () => {
  it('saves it with its scan, then shows History with the new photo and no note', async () => {
    await onPlantPage();

    await choose('camera');

    expect(await screen.findByText('Monstera · 2 photos')).toBeVisible();
    expect(added).toEqual([{ uploadId: UPLOAD, source: 'diary', analysis: { id: ANALYSIS } }]);
    expect(note()).not.toBeInTheDocument();
  });

  it.each([
    ['the quota is used up', { message: 'Limit' }, 429],
    ['the reading times out', { message: 'Slow' }, 504],
    ['no plant is found', { ...scanAnswer, isPlant: false }, 200],
  ])('saves it without a scan and says so when %s', async (_, body, status) => {
    scanWith(body, status);
    await onPlantPage();

    await choose();

    expect(await screen.findByText('Monstera · 2 photos')).toBeVisible();
    expect(note()).toBeVisible();
    expect(added).toEqual([{ uploadId: UPLOAD, source: 'diary' }]);
  });

  it('works from History, staying there: with one photo, from the card', async () => {
    scanWith({ message: 'Limit' }, 429);
    renderAt('/plants/p-monty/history');
    await onHistory();

    await choose();

    // The card with the button is gone once there are two photos; the flow finishes all the same.
    expect(await screen.findByText('Monstera · 2 photos')).toBeVisible();
    expect(note()).toBeVisible();
    expect(screen.queryByText('Add a second photo in about a week.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take a new photo' })).toBeVisible();
  });

  it('shows the reading screen, and Cancel saves nothing', async () => {
    upload.mockReturnValue(new Promise(() => {}));
    await onPlantPage();
    const user = await choose();

    expect(await screen.findByRole('dialog', { name: 'Reading the photo…' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(added).toEqual([]);
  });
});

describe('when the photo cannot be saved', () => {
  it('stays with a retry that does not read the photo a second time', async () => {
    upload.mockRejectedValueOnce(new ApiError(0, 'Network error'));
    await onPlantPage();
    const user = await choose();

    const failed = await screen.findByRole('dialog', { name: "The photo wasn't saved" });
    expect(failed).toHaveTextContent("We couldn't reach the server.");
    expect(added).toEqual([]);

    await user.click(within(failed).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Monstera · 2 photos')).toBeVisible();
    expect(scans).toBe(1);
    expect(added).toHaveLength(1);
  });

  it('has a way back', async () => {
    upload.mockRejectedValue(new ApiError(500, 'x'));
    await onPlantPage();
    const user = await choose();

    await user.click(await screen.findByRole('button', { name: 'Back' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Full history' })).toBeVisible();
  });

  it('offers no retry when the plant has as many photos as it can', async () => {
    server.use(http.post('/api/plants/:id/photos', () => HttpResponse.json({ message: 'A plant can have at most 100 photos.' }, { status: 409 })));
    await onPlantPage();

    await choose();

    expect(await screen.findByText('A plant can have at most 100 photos.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('asks for another photo when the file cannot be read', async () => {
    resize.mockRejectedValue(new UnreadableImageError());
    await onPlantPage();

    await choose();

    expect(await screen.findByRole('button', { name: 'Choose another photo' })).toBeVisible();
    expect(upload).not.toHaveBeenCalled();
  });
});
