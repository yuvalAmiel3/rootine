import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithClient } from '@/test/render';
import { ScrollManager } from './scroll-manager';

// Controls: push and replace to another page, change only the search, and the Back and Forward buttons.
function Controls() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => void navigate('/plants/p1')}>Open plant</button>
      <button onClick={() => void navigate('/plants/p1', { replace: true })}>Plant added (redirect)</button>
      <button onClick={() => void navigate('/?room=kitchen')}>Filter</button>
      <button onClick={() => void navigate('/', { replace: true, state: null })}>Clear state</button>
      <button onClick={() => void navigate(-1)}>Back</button>
      <button onClick={() => void navigate(1)}>Forward</button>
    </>
  );
}

const renderApp = (route = '/') =>
  renderWithClient(
    <>
      <ScrollManager />
      <Controls />
      <Routes>
        <Route path="/" element={<p>Home</p>} />
        <Route path="/plants/:id" element={<p>Plant page</p>} />
      </Routes>
    </>,
    { route },
  );

// A window whose scroll position is whatever the page or the code last set, like a real browser,
// as long as the page is tall enough (pageHeight.reachable: how far down it can go).
let scrollY = 0;
let reach = Infinity;
let scrollTo = vi.fn();
const scrollPage = (y: number) => {
  scrollY = Math.min(y, reach);
  act(() => void window.dispatchEvent(new Event('scroll')));
};

beforeEach(() => {
  scrollY = 0;
  reach = Infinity;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollY });
  scrollTo = vi.fn((_x: number, y: number) => {
    scrollY = Math.min(y, reach);
  });
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => vi.useRealTimers());

describe('ScrollManager', () => {
  it('does not scroll on the first render (the browser restores a reload itself)', () => {
    renderApp('/plants/p1');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('goes to the top when a link opens another page', async () => {
    const user = userEvent.setup();
    renderApp();
    scrollPage(700);

    await user.click(screen.getByRole('button', { name: 'Open plant' }));

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(scrollY).toBe(0);
  });

  it('goes to the top when the app redirects to another page, like after "Add plant"', async () => {
    const user = userEvent.setup();
    renderApp();
    scrollPage(700);

    await user.click(screen.getByRole('button', { name: 'Plant added (redirect)' }));

    expect(screen.getByText('Plant page')).toBeVisible();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('does not scroll when only the address filter or the router state changes on the same page', async () => {
    const user = userEvent.setup();
    renderApp();
    scrollPage(700);

    await user.click(screen.getByRole('button', { name: 'Filter' }));
    await user.click(screen.getByRole('button', { name: 'Clear state' }));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollY).toBe(700);
  });

  it('returns to where each page was scrolled to on Back and Forward', async () => {
    const user = userEvent.setup();
    renderApp();
    scrollPage(640); // reading the home list
    await user.click(screen.getByRole('button', { name: 'Open plant' }));
    scrollPage(120); // a little way down the plant page
    scrollTo.mockClear();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 640);
    expect(scrollY).toBe(640);

    await user.click(screen.getByRole('button', { name: 'Forward' }));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 120);
    expect(scrollY).toBe(120);
  });

  it('keeps one position per history entry: a page opened twice is remembered separately', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: 'Open plant' }));
    scrollPage(300);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Open plant' })); // a new entry for the same page
    expect(scrollY).toBe(0); // starts at the top again, not at 300
  });

  describe('when the page is not tall enough yet on Back', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] }));

    async function backToShortPage() {
      renderApp();
      scrollPage(900);
      fireEvent.click(screen.getByRole('button', { name: 'Open plant' }));
      scrollPage(0);
      reach = 0; // the home list has not loaded: nothing to scroll yet
      scrollTo.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    }

    it('keeps trying on the next frames and stops once it is there', async () => {
      await backToShortPage();
      expect(scrollY).toBe(0);
      const attempts = () => scrollTo.mock.calls.filter(([, y]) => y === 900).length;
      expect(attempts()).toBe(1);

      await act(() => vi.advanceTimersByTimeAsync(50));
      expect(attempts()).toBeGreaterThan(1); // tried again

      reach = Infinity; // the list has loaded
      await act(() => vi.advanceTimersByTimeAsync(40));
      expect(scrollY).toBe(900);
      const done = attempts();
      await act(() => vi.advanceTimersByTimeAsync(500));
      expect(attempts()).toBe(done); // no more attempts
    });

    it('gives up after a short while instead of trying forever', async () => {
      await backToShortPage();

      await act(() => vi.advanceTimersByTimeAsync(5000));
      const attempts = scrollTo.mock.calls.filter(([, y]) => y === 900).length;
      await act(() => vi.advanceTimersByTimeAsync(5000));

      expect(scrollTo.mock.calls.filter(([, y]) => y === 900).length).toBe(attempts);
      expect(attempts).toBeLessThanOrEqual(32);
    });

    it('stops as soon as the user scrolls themselves, so it never fights them', async () => {
      await backToShortPage();
      await act(() => vi.advanceTimersByTimeAsync(40));
      const before = scrollTo.mock.calls.length;

      fireEvent.wheel(window);
      await act(() => vi.advanceTimersByTimeAsync(500));

      expect(scrollTo.mock.calls.length).toBe(before);
    });
  });
});
