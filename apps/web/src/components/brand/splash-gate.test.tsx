import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SplashGate } from './splash-gate';

const SEEN = 'rootine-splash-seen';

function gate(ready: boolean, failed = false): ReactNode {
  return (
    <SplashGate ready={ready} failed={failed}>
      <p>The app</p>
    </SplashGate>
  );
}

const scanLine = (container: HTMLElement) => container.querySelector('.splash-scan') as HTMLElement;
const endCycle = (container: HTMLElement) => fireEvent.animationIteration(scanLine(container));

afterEach(() => vi.unstubAllGlobals());

describe('SplashGate', () => {
  it('shows the status label while the check runs, and the app only once it is done', () => {
    sessionStorage.clear();
    const { rerender } = render(gate(false));

    expect(screen.getByRole('status')).toHaveTextContent('Loading Rootine');
    expect(screen.queryByText('The app')).not.toBeInTheDocument();

    rerender(gate(true));
    expect(screen.getByText('The app')).toBeInTheDocument();
  });

  it('remembers in the browser session that it was shown', () => {
    sessionStorage.clear();
    render(gate(false));

    expect(sessionStorage.getItem(SEEN)).toBe('1');
  });

  describe('on the first load in a session', () => {
    it('stays for a full cycle even when the check is already done, then sweeps away', async () => {
      sessionStorage.clear();
      const { container } = render(gate(true));

      expect(screen.getByRole('status')).not.toHaveClass('splash-sweeping');

      endCycle(container);
      expect(screen.getByRole('status')).toHaveClass('splash-sweeping');
      expect(container.querySelector('.splash-sweep-line')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), {
        timeout: 2000,
      });
    });

    it('keeps cycling while the check is not done, and leaves at the first cycle end after it is', () => {
      sessionStorage.clear();
      const { container, rerender } = render(gate(false));

      endCycle(container);
      endCycle(container);
      expect(screen.getByRole('status')).not.toHaveClass('splash-sweeping');

      rerender(gate(true));
      expect(screen.getByRole('status')).not.toHaveClass('splash-sweeping');
      endCycle(container);
      expect(screen.getByRole('status')).toHaveClass('splash-sweeping');
    });

    it('does not wait for a cycle when the check failed', () => {
      sessionStorage.clear();
      render(gate(true, true));

      expect(screen.getByRole('status')).toHaveClass('splash-sweeping');
    });
  });

  describe('on a later load in the same session', () => {
    it('shows the still splash (leaf complete, no scan line) while the check runs', () => {
      sessionStorage.setItem(SEEN, '1');
      render(gate(false));

      expect(screen.getByRole('status')).toHaveClass('splash-still');
      expect(screen.getByRole('status')).not.toHaveClass('splash-sweeping');
    });

    it('sweeps away as soon as the check is done, without waiting for a cycle', async () => {
      sessionStorage.setItem(SEEN, '1');
      const { rerender } = render(gate(false));

      rerender(gate(true));

      expect(screen.getByRole('status')).toHaveClass('splash-sweeping');
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), {
        timeout: 2000,
      });
    });

    it('still runs the sweep once when the check was already done', async () => {
      sessionStorage.setItem(SEEN, '1');
      render(gate(true));

      expect(screen.getByRole('status')).toHaveClass('splash-still', 'splash-sweeping');
      expect(screen.getByText('The app')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), {
        timeout: 2000,
      });
    });
  });

  it('only the first load of a session animates the sprout', () => {
    sessionStorage.clear();
    render(gate(false));

    expect(screen.getByRole('status')).not.toHaveClass('splash-still');
  });

  describe('with reduced motion', () => {
    it('has no minimum and fades out instead of sweeping', async () => {
      sessionStorage.clear();
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      render(gate(true));

      const status = screen.getByRole('status');
      expect(status).toHaveClass('splash-fading');
      expect(status).not.toHaveClass('splash-sweeping');
      await act(async () => {});
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument(), {
        timeout: 2000,
      });
    });
  });
});
