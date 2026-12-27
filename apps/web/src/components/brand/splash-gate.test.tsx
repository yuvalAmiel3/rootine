import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import splashCss from '@/index.css?raw';
import { SplashGate } from './splash-gate';
import splashScreenSource from './splash-screen.tsx?raw';

const SEEN = 'rootine-splash-seen';

function gate(ready: boolean, failed = false): ReactNode {
  return (
    <SplashGate ready={ready} failed={failed}>
      <p>The app</p>
    </SplashGate>
  );
}

const stubReducedMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('SplashGate', () => {
  it('shows the status label while the check runs, and the app only once it is done and the splash starts to leave', () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    const { rerender } = render(gate(false));

    expect(screen.getByRole('status')).toHaveTextContent('Loading Rootine');
    expect(screen.queryByText('The app')).not.toBeInTheDocument();

    // The check is done, but the first load holds the wordmark: the app is not mounted yet, so
    // whatever it animates on arrival (the Welcome screen) does not play where nobody can see it.
    rerender(gate(true));
    expect(screen.queryByText('The app')).not.toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(699));
    expect(screen.queryByText('The app')).not.toBeInTheDocument();

    // The splash starts to fade: the app arrives with it, under the fade.
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('status')).toHaveClass('splash-fading');
    expect(screen.getByText('The app')).toBeInTheDocument();
  });

  it('on a later load the app is mounted as soon as the check is done, under the fading splash', () => {
    sessionStorage.setItem(SEEN, '1');
    const { rerender } = render(gate(false));
    expect(screen.queryByText('The app')).not.toBeInTheDocument();

    rerender(gate(true));

    expect(screen.getByRole('status')).toHaveClass('splash-fading');
    expect(screen.getByText('The app')).toBeInTheDocument();
  });

  it('a failed check mounts the app at once', () => {
    sessionStorage.clear();
    render(gate(true, true));

    expect(screen.getByText('The app')).toBeInTheDocument();
  });

  it('remembers in the browser session that it was shown', () => {
    sessionStorage.clear();
    render(gate(false));

    expect(sessionStorage.getItem(SEEN)).toBe('1');
  });

  it('is the wordmark and nothing else: no viewfinder, no scan line, no sprout', () => {
    sessionStorage.clear();
    const { container } = render(gate(false));

    const word = screen.getByRole('status').querySelector('.splash-wordmark')!;
    expect(word).toHaveTextContent('Rootine');
    expect(word).toHaveAttribute('aria-hidden', 'true'); // the status text says it once
    expect(container.querySelector('.splash-vf, .splash-scan, svg')).toBeNull();
  });

  describe('on the first load in a session', () => {
    it('rises in, and stays at least 700 ms even when the check is already done, then fades away', () => {
      vi.useFakeTimers();
      sessionStorage.clear();
      render(gate(true));

      expect(screen.getByRole('status')).not.toHaveClass('splash-still');
      act(() => void vi.advanceTimersByTime(699));
      expect(screen.getByRole('status')).not.toHaveClass('splash-fading');

      act(() => void vi.advanceTimersByTime(1));
      expect(screen.getByRole('status')).toHaveClass('splash-fading');
      fireEvent.animationEnd(screen.getByRole('status'));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('waits for the check when it takes longer than that, and fades right after', () => {
      vi.useFakeTimers();
      sessionStorage.clear();
      const { rerender } = render(gate(false));

      act(() => void vi.advanceTimersByTime(3000));
      expect(screen.getByRole('status')).not.toHaveClass('splash-fading');

      rerender(gate(true));
      expect(screen.getByRole('status')).toHaveClass('splash-fading');
    });

    it('does not hold back a failed check', () => {
      sessionStorage.clear();
      render(gate(true, true));

      expect(screen.getByRole('status')).toHaveClass('splash-fading');
    });

    it('goes even if the fade animation never reports its end (the backstop)', () => {
      vi.useFakeTimers();
      sessionStorage.clear();
      render(gate(true, true));

      act(() => void vi.advanceTimersByTime(400));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('stops its timers when it goes away', () => {
      vi.useFakeTimers();
      sessionStorage.clear();
      const { unmount } = render(gate(false));
      expect(vi.getTimerCount()).toBe(1);

      unmount();

      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('on a later load in the same session', () => {
    it('shows the wordmark at rest, with no rise, while the check runs', () => {
      sessionStorage.setItem(SEEN, '1');
      render(gate(false));

      expect(screen.getByRole('status')).toHaveClass('splash-still');
    });

    it('fades away as soon as the check is done, with no minimum', () => {
      sessionStorage.setItem(SEEN, '1');
      const { rerender } = render(gate(false));

      rerender(gate(true));

      expect(screen.getByRole('status')).toHaveClass('splash-fading');
      fireEvent.animationEnd(screen.getByRole('status'));
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });

  describe('with reduced motion', () => {
    it('has no minimum and no fade: it is gone as soon as the check is done', () => {
      sessionStorage.clear();
      stubReducedMotion();
      const { rerender } = render(gate(false));
      expect(screen.getByRole('status')).toBeInTheDocument();

      rerender(gate(true));

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByText('The app')).toBeVisible();
    });

    it('the stylesheet switches the wordmark rise off', () => {
      expect(splashCss).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.splash-wordmark \{\s*animation: none;/);
    });
  });
});

describe('the splash look', () => {
  it('uses design tokens only: no hex, rgb or white/black in the component', () => {
    expect(splashScreenSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(splashScreenSource).not.toMatch(/\b(?:rgb|rgba|hsl|oklch)\(/);
    expect(splashScreenSource).not.toMatch(/\b(?:bg|text|border)-(?:white|black)\b/);
  });

  it('rises over 500 ms after 100 ms, with the heading font at 52px, weight 800 and -0.045em spacing', () => {
    expect(splashCss).toMatch(/\.splash-wordmark \{\s*animation: splash-rise 500ms ease-out 100ms both;/);
    expect(splashScreenSource).toContain('font-heading');
    expect(splashScreenSource).toContain('text-[3.25rem]'); // 52px
    expect(splashScreenSource).toContain('font-extrabold'); // 800
    expect(splashScreenSource).toContain('tracking-[-0.045em]');
  });
});
