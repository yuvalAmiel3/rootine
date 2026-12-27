import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { healthyCondition, unclearCondition } from '@/test/fixtures';
import { server } from '@/test/server';
import { UnreadableImageError } from '@/lib/resize-image';
import identifyingScreenSource from './identifying-screen.tsx?raw';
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

async function choosePhoto(onIdentified = vi.fn(), onPhoto = vi.fn()) {
  const user = userEvent.setup();
  render(<IdentifyFromPhoto onIdentified={onIdentified} onPhoto={onPhoto} />);
  await user.upload(screen.getByLabelText('Photo to identify'), new File(['x'], 'plant.jpg', { type: 'image/jpeg' }));
  return { user, onIdentified, onPhoto };
}

beforeEach(() => {
  resize.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

describe('IdentifyFromPhoto', () => {
  it('starts with the button and the privacy note', () => {
    render(<IdentifyFromPhoto onIdentified={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeEnabled();
    expect(screen.getByText(/Our AI assistant will identify your plant/)).toBeInTheDocument();
    // The provider is not in the main line; it is one tap away.
    expect(screen.queryByText(/Gemini/)).not.toBeInTheDocument();
  });

  it('"How it works" opens a sheet that names Google Gemini and the free-tier use of photos', async () => {
    const user = userEvent.setup();
    render(<IdentifyFromPhoto onIdentified={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'How it works' }));

    const sheet = await screen.findByRole('dialog', { name: 'How photos work' });
    expect(sheet).toHaveTextContent('Google Gemini');
    expect(sheet).toHaveTextContent(/free tier/i);
    expect(sheet).toHaveTextContent(/improve Google's services/);
  });

  it('the sheet says a saved photo can be seen by anyone with its link, and that deleting the plant deletes it', async () => {
    const user = userEvent.setup();
    render(<IdentifyFromPhoto onIdentified={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'How it works' }));

    const sheet = await screen.findByRole('dialog', { name: 'How photos work' });
    expect(sheet).toHaveTextContent(/Anyone who has the exact link/);
    expect(sheet).toHaveTextContent(/no login on photo links/);
    expect(sheet).toHaveTextContent(/Delete the plant and its photo is deleted too/);
    expect(sheet).toHaveTextContent(/If you don't add the plant, nothing is saved/);
    expect(sheet).not.toHaveTextContent(/does not keep it/);
  });

  it('takes any photo from camera or gallery: the input has no capture attribute', () => {
    render(<IdentifyFromPhoto onIdentified={vi.fn()} />);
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

    const screenDialog = await screen.findByRole('dialog', { name: 'Looking closely' });
    expect(screenDialog).toHaveTextContent('Finding the leaves…');
    expect(screenDialog.querySelector('img[src="blob:preview"]')).toBeInTheDocument();
    expect(screenDialog.querySelector('.splash-scan')).toBeInTheDocument();
    expect(screenDialog.querySelectorAll('.splash-corner')).toHaveLength(4);
    expect(screenDialog).toHaveClass('fixed', 'inset-0');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeInTheDocument();
    expect(request.aborted).toBe(true); // the request is cancelled, not just hidden
  });

  it('is a modal dialog: focus starts on Cancel, and the photo is decorative (the heading says what happens)', async () => {
    stubHangingRequest();
    await choosePhoto();

    const dialog = await screen.findByRole('dialog', { name: 'Looking closely' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(dialog.querySelectorAll('img')).toHaveLength(1); // the photo, once, full screen: no blurred copy behind it
    expect(dialog.querySelector('img')).toHaveAttribute('alt', '');
    // The page behind is hidden from screen readers while the dialog is open.
    expect(screen.queryByRole('button', { name: 'Identify from photo' })).not.toBeInTheDocument();
  });

  describe('the identifying screen', () => {
    afterEach(() => vi.useRealTimers());

    const stubReducedMotion = () =>
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    const line = () => screen.getByRole('dialog').querySelector('p')!;

    it('shows the first line, then changes it every couple of seconds and starts over', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      stubHangingRequest();
      await choosePhoto();
      await screen.findByRole('dialog', { name: 'Looking closely' });

      expect(line()).toHaveTextContent('Finding the leaves…');
      act(() => void vi.advanceTimersByTime(2200));
      expect(line()).toHaveTextContent('Matching the species…');
      act(() => void vi.advanceTimersByTime(2200));
      expect(line()).toHaveTextContent('Checking how it looks…');
      act(() => void vi.advanceTimersByTime(2200));
      expect(line()).toHaveTextContent('Finding the leaves…');
    });

    it('stays on the first line when the user prefers reduced motion', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      stubReducedMotion();
      stubHangingRequest();
      await choosePhoto();
      await screen.findByRole('dialog', { name: 'Looking closely' });

      // One step is enough to see a cycling line move (a whole number of laps would land back on it).
      act(() => void vi.advanceTimersByTime(2300));

      expect(line()).toHaveTextContent('Finding the leaves…');
    });

    it('stops the timer when the screen closes', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      stubHangingRequest();
      const { user } = await choosePhoto();
      await screen.findByRole('dialog', { name: 'Looking closely' });
      expect(vi.getTimerCount()).toBe(1);

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(vi.getTimerCount()).toBe(0);
    });

    it('has three dots, one warn and two ok, and a round Cancel button with an icon and no visible text', async () => {
      stubHangingRequest();
      await choosePhoto();
      const dialog = await screen.findByRole('dialog', { name: 'Looking closely' });

      const dots = [...dialog.querySelectorAll('[aria-hidden="true"] > span')];
      expect(dots.map((dot) => (dot.className.match(/bg-(warn|ok)\b/) ?? [])[1])).toEqual(['warn', 'ok', 'ok']);
      // The text in the sheet is centered.
      const sheet = dialog.querySelector('h2')!.parentElement!;
      expect(sheet).toHaveClass('items-center', 'text-center');
      const buttons = within(dialog).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0]).toHaveAccessibleName('Cancel');
      expect(buttons[0]).toHaveClass('rounded-full');
      // The frame is laid over the whole photo area, later in the page: the button must sit above it to be tappable.
      expect(buttons[0]).toHaveClass('z-10');
      expect(buttons[0]).toHaveTextContent('');
      expect(buttons[0].querySelector('svg')).toBeInTheDocument();
    });

    it('puts a large viewfinder over the photo above the sheet, with 28px side margins', async () => {
      stubHangingRequest();
      await choosePhoto();
      const dialog = await screen.findByRole('dialog', { name: 'Looking closely' });

      const frame = dialog.querySelector('.splash-vf')!;
      expect(frame.parentElement).toHaveClass('inset-x-7', 'bottom-6'); // 1.75rem = 28px
      expect(frame).toHaveClass('[--vf-w:100%]', '[--vf-h:100%]', 'vf-band'); // the soft glowing scan band
      expect(dialog.querySelectorAll('.splash-corner')).toHaveLength(4);
    });

    it('uses design tokens only: no hex, rgb or white/black in the component', () => {
      expect(identifyingScreenSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(identifyingScreenSource).not.toMatch(/\b(?:rgb|rgba|hsl|oklch)\(/);
      expect(identifyingScreenSource).not.toMatch(/\b(?:bg|text|border|from|to|via)-(?:white|black)\b/);
    });
  });

  it('Escape cancels, like the Cancel button', async () => {
    const request = stubHangingRequest();
    const { user } = await choosePhoto();
    await screen.findByRole('dialog', { name: 'Looking closely' });

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(request.aborted).toBe(true);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeEnabled();
  });

  it('hands the answer to the form when there are candidates, closes the screen, and shows nothing of its own', async () => {
    const result = { isPlant: true, candidates: [monstera, pothos, fern], note: null, condition: healthyCondition };
    answer(result);
    const { onIdentified } = await choosePhoto();

    await waitFor(() => expect(onIdentified).toHaveBeenCalledExactlyOnceWith(result));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The candidates are the result sheet's business now.
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.queryByAltText('Your photo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toBeEnabled();
  });

  it('shows the thumbnail with a "not a plant" answer too', async () => {
    answer({ isPlant: false, candidates: [], note: 'A table.', condition: unclearCondition });
    await choosePhoto();
    await screen.findByText(/does not look like a plant/);
    expect(screen.getByAltText('Your photo')).toBeInTheDocument();
  });

  it('with autoStart it tries to open the photo picker and focuses the button as a fallback', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(<IdentifyFromPhoto onIdentified={vi.fn()} autoStart />);

    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Identify from photo' })).toHaveFocus();
    click.mockRestore();
  });

  it('with autoStart opens the picker exactly once under StrictMode, which runs effects twice', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(
      <StrictMode>
        <IdentifyFromPhoto onIdentified={vi.fn()} autoStart />
      </StrictMode>,
    );

    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('without autoStart it leaves the picker closed', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(<IdentifyFromPhoto onIdentified={vi.fn()} />);
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('does not hand over an answer without candidates, and says so itself', async () => {
    answer({ isPlant: false, candidates: [], note: 'A table.', condition: unclearCondition });
    const { onIdentified } = await choosePhoto();

    await screen.findByText(/does not look like a plant/);
    expect(onIdentified).not.toHaveBeenCalled();
  });

  it('says so when the photo is not a plant', async () => {
    answer({ isPlant: false, candidates: [], note: 'It is a table.', condition: unclearCondition });
    await choosePhoto();
    expect(await screen.findByText(/does not look like a plant/)).toHaveTextContent('It is a table. Try another photo.');
  });

  it('says so when it is a plant it could not identify, and points to the Species field', async () => {
    answer({ isPlant: true, candidates: [], note: 'Too blurry.', condition: unclearCondition });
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
    answer({ isPlant: true, candidates: [monstera], note: null, condition: healthyCondition });
    const onPhoto = vi.fn();

    const { onIdentified } = await choosePhoto(vi.fn(), onPhoto);

    await waitFor(() => expect(onIdentified).toHaveBeenCalled());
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
