import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/test/server';
import { UnreadableImageError } from '@/lib/resize-image';
import { IdentifyFromPhoto } from './identify-from-photo';

const resize = vi.hoisted(() => vi.fn());
vi.mock('@/lib/resize-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/resize-image')>()),
  resizeImage: resize,
}));

const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.92 };
const pothos = { commonName: 'Golden pothos', scientificName: null, confidence: 0.55 };
const fern = { commonName: 'Boston fern', scientificName: 'Nephrolepis exaltata', confidence: 0.3 };

const answer = (body: JsonBodyType, status = 200) =>
  server.use(http.post('/api/plants/identify', () => HttpResponse.json(body, { status })));

async function choosePhoto(onPick = vi.fn(), onPhoto = vi.fn()) {
  const user = userEvent.setup();
  render(<IdentifyFromPhoto onPick={onPick} onPhoto={onPhoto} />);
  await user.upload(screen.getByLabelText('Photo to identify'), new File(['x'], 'plant.jpg', { type: 'image/jpeg' }));
  return { user, onPick, onPhoto };
}

beforeEach(() => {
  resize.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

describe('IdentifyFromPhoto', () => {
  it('starts with the button and the privacy note', () => {
    render(<IdentifyFromPhoto onPick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeEnabled();
    expect(screen.getByText(/Our AI assistant will identify your plant/)).toBeInTheDocument();
    // The provider is not in the main line; it is one tap away.
    expect(screen.queryByText(/Gemini/)).not.toBeInTheDocument();
  });

  it('"How it works" opens a sheet that names Google Gemini and the free-tier use of photos', async () => {
    const user = userEvent.setup();
    render(<IdentifyFromPhoto onPick={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'How it works' }));

    const sheet = await screen.findByRole('dialog', { name: 'How photos work' });
    expect(sheet).toHaveTextContent('Google Gemini');
    expect(sheet).toHaveTextContent(/free tier/i);
    expect(sheet).toHaveTextContent(/improve Google's services/);
  });

  it('the sheet says a saved photo can be seen by anyone with its link, and that deleting the plant deletes it', async () => {
    const user = userEvent.setup();
    render(<IdentifyFromPhoto onPick={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'How it works' }));

    const sheet = await screen.findByRole('dialog', { name: 'How photos work' });
    expect(sheet).toHaveTextContent(/Anyone who has the exact link/);
    expect(sheet).toHaveTextContent(/no login on photo links/);
    expect(sheet).toHaveTextContent(/Delete the plant and its photo is deleted too/);
    expect(sheet).toHaveTextContent(/If you don't add the plant, nothing is saved/);
    expect(sheet).not.toHaveTextContent(/does not keep it/);
  });

  it('takes any photo from camera or gallery: the input has no capture attribute', () => {
    render(<IdentifyFromPhoto onPick={vi.fn()} />);
    const input = screen.getByLabelText('Photo to identify');
    expect(input).not.toHaveAttribute('capture');
    expect(input).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
  });

  // A request that never answers; it ends only when the app aborts it.
  function stubHangingRequest() {
    const state = { aborted: false };
    vi.stubGlobal(
      'fetch',
      (_url: unknown, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => {
            state.aborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          }),
        ),
    );
    return state;
  }

  it('shows a full-screen dialog with the photo in the viewfinder while identifying, and Cancel stops it', async () => {
    const request = stubHangingRequest();
    const { user } = await choosePhoto();

    const screenDialog = await screen.findByRole('dialog', { name: 'Looking closely at your plant' });
    expect(screenDialog).toHaveTextContent('Leaves, shape and colour. This usually takes a few seconds.');
    expect(screenDialog.querySelector('img[src="blob:preview"]')).toBeInTheDocument();
    expect(screenDialog.querySelector('.splash-scan')).toBeInTheDocument();
    expect(screenDialog.querySelectorAll('.splash-corner')).toHaveLength(4);
    expect(screenDialog).toHaveClass('fixed', 'inset-0');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeInTheDocument();
    expect(request.aborted).toBe(true); // the request is cancelled, not just hidden
  });

  it('is a modal dialog: focus starts on Cancel, and the photos are decorative (no alt text to read twice)', async () => {
    stubHangingRequest();
    await choosePhoto();

    const dialog = await screen.findByRole('dialog', { name: 'Looking closely at your plant' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(dialog.querySelectorAll('img')).toHaveLength(2); // blurred backdrop and the sharp photo
    for (const img of dialog.querySelectorAll('img')) expect(img).toHaveAttribute('alt', '');
    // The page behind is hidden from screen readers while the dialog is open.
    expect(screen.queryByRole('button', { name: 'Identify from photo' })).not.toBeInTheDocument();
  });

  it('Escape cancels, like the Cancel button', async () => {
    const request = stubHangingRequest();
    const { user } = await choosePhoto();
    await screen.findByRole('dialog', { name: 'Looking closely at your plant' });

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(request.aborted).toBe(true);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeEnabled();
  });

  it('closes by itself when the answer arrives', async () => {
    answer({ isPlant: true, candidates: [monstera], note: null });
    await choosePhoto();

    expect(await screen.findByRole('group', { name: 'Possible matches' })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the candidates with confidence words and pre-fills the species of the one picked', async () => {
    answer({ isPlant: true, candidates: [monstera, pothos, fern], note: null });
    const { user, onPick } = await choosePhoto();

    const group = await screen.findByRole('group', { name: 'Possible matches' });
    expect(group).toHaveTextContent('Swiss cheese plant');
    expect(group).toHaveTextContent('Monstera deliciosa');
    expect(group).toHaveTextContent('Very likely');
    expect(group).toHaveTextContent('Likely');
    expect(group).toHaveTextContent('Possible');
    expect(group).not.toHaveTextContent('%');

    await user.click(screen.getByRole('button', { name: /Golden pothos/ }));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('Golden pothos');
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeInTheDocument();
  });

  it('keeps a small thumbnail of the photo next to the answer, so it is clear what it refers to', async () => {
    answer({ isPlant: true, candidates: [monstera], note: null });
    await choosePhoto();

    await screen.findByRole('group', { name: 'Possible matches' });

    expect(screen.getByAltText('Your photo')).toHaveAttribute('src', 'blob:preview');
  });

  it('puts the photo on top and the candidates full width below it, with the confidence as a pill in the card', async () => {
    answer({ isPlant: true, candidates: [monstera], note: null });
    await choosePhoto();

    const group = await screen.findByRole('group', { name: 'Possible matches' });
    const photo = screen.getByAltText('Your photo');

    expect(photo.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = screen.getByRole('button', { name: /Swiss cheese plant/ });
    expect(card).toHaveTextContent('Very likely'); // inside the card, under the name
  });

  it('shows the thumbnail with a "not a plant" answer too', async () => {
    answer({ isPlant: false, candidates: [], note: 'A table.' });
    await choosePhoto();
    await screen.findByText(/does not look like a plant/);
    expect(screen.getByAltText('Your photo')).toBeInTheDocument();
  });

  it('with autoStart it tries to open the photo picker and focuses the button as a fallback', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(<IdentifyFromPhoto onPick={vi.fn()} autoStart />);

    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toHaveFocus();
    click.mockRestore();
  });

  it('with autoStart opens the picker exactly once under StrictMode, which runs effects twice', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(
      <StrictMode>
        <IdentifyFromPhoto onPick={vi.fn()} autoStart />
      </StrictMode>,
    );

    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('without autoStart it leaves the picker closed', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(<IdentifyFromPhoto onPick={vi.fn()} />);
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('"None of these" closes the list without picking anything', async () => {
    answer({ isPlant: true, candidates: [monstera], note: null });
    const { user, onPick } = await choosePhoto();

    await user.click(await screen.findByRole('button', { name: "None of these, I'll type it" }));

    expect(onPick).not.toHaveBeenCalled();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('says so when the photo is not a plant', async () => {
    answer({ isPlant: false, candidates: [], note: 'It is a table.' });
    await choosePhoto();
    expect(await screen.findByText(/does not look like a plant/)).toHaveTextContent('It is a table. Try another photo.');
  });

  it('says so when it is a plant it could not identify, and points to the Species field', async () => {
    answer({ isPlant: true, candidates: [], note: 'Too blurry.' });
    await choosePhoto();
    expect(await screen.findByText(/could not tell which/)).toHaveTextContent('Too blurry. Type the species below.');
  });

  it.each([
    [429, { message: 'You are identifying plants too fast. Try again in a minute.' }, /too fast/],
    [503, { message: 'Plant identification is not available right now. Try again later, or type the species yourself.' }, /not available right now/],
    [504, { message: 'Identification took too long. Try again.' }, /type the species yourself/],
    [502, { message: 'Could not read the identification result.' }, /type the species yourself/],
  ])('shows a plain message for a %s answer', async (status, body, expected) => {
    answer(body, status);
    await choosePhoto();
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
  });

  it('hands the shrunk photo to the form once it has been identified, so the form can save it', async () => {
    const shrunk = new Blob(['shrunk'], { type: 'image/jpeg' });
    resize.mockResolvedValue(shrunk);
    answer({ isPlant: true, candidates: [monstera], note: null });
    const onPhoto = vi.fn();

    await choosePhoto(vi.fn(), onPhoto);

    await screen.findByRole('group', { name: 'Possible matches' });
    expect(onPhoto).toHaveBeenCalledExactlyOnceWith(shrunk);
  });

  it('does not hand over a photo that could not be identified', async () => {
    answer({ message: 'Too many' }, 429);
    const onPhoto = vi.fn();

    await choosePhoto(vi.fn(), onPhoto);

    await screen.findByRole('alert');
    expect(onPhoto).not.toHaveBeenCalled();
  });

  it('shows a plain message when the network is down', async () => {
    server.use(http.post('/api/plants/identify', () => HttpResponse.error()));
    await choosePhoto();
    expect(await screen.findByRole('alert')).toHaveTextContent(/type the species yourself/);
  });

  it('asks for another file when the browser cannot read the photo, without calling the API', async () => {
    resize.mockRejectedValue(new UnreadableImageError());
    const called = vi.fn();
    server.use(http.post('/api/plants/identify', () => (called(), HttpResponse.json({}))));
    await choosePhoto();
    expect(await screen.findByRole('alert')).toHaveTextContent(/JPEG, PNG or WebP/);
    expect(called).not.toHaveBeenCalled();
  });
});
