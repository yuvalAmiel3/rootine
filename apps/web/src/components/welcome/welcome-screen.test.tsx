import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import splashCss from '@/index.css?raw';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import cardsSource from './welcome-cards.tsx?raw';
import screenSource from './welcome-screen.tsx?raw';
import { WelcomeScreen } from './welcome-screen';

afterEach(() => vi.useRealTimers());

const renderWelcome = () => renderWithClient(<WelcomeScreen />, { route: '/welcome' });
const delayOf = (element: Element | null) => (element as HTMLElement).style.getPropertyValue('--welcome-delay');

// The welcome rules of index.css, from their comment to the end of the file.
const welcomeCss = splashCss.slice(splashCss.indexOf("The Welcome screen's timed sequence"));

describe('WelcomeScreen: what it says', () => {
  it('has the heading, the line and the three ways in', () => {
    renderWelcome();

    expect(screen.getByRole('heading', { level: 1, name: 'Your plants, remembered.' })).toBeVisible();
    expect(screen.getByText('Snap it today. Snap it again next month. See exactly what changed.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try it with a demo garden' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/sign-up');
  });

  it('has both photos, decorative, with the pills and the label as real text in the page from the start', () => {
    const { container } = renderWelcome();

    const photos = container.querySelectorAll('img');
    expect(photos).toHaveLength(2);
    photos.forEach((photo) => {
      expect(photo).toHaveAttribute('alt', ''); // decorative: the text says what they show
      expect(photo).toHaveAttribute('width');
      expect(photo).toHaveAttribute('height'); // no layout jump while they load
    });
    expect(photos[0]).toHaveAttribute('fetchpriority', 'high');
    expect(screen.getByText('Yellow leaves')).toHaveClass('bg-warn-soft', 'text-warn-ink');
    expect(screen.getByText('Recovered')).toHaveClass('bg-ok-soft', 'text-ok-ink');
    expect(screen.getByText('3 WEEKS LATER')).toHaveClass('font-mono');
  });

  it('puts the texts in reading order: sick plant, then three weeks later, then recovered', () => {
    const { container } = renderWelcome();
    const order = ['Yellow leaves', '3 WEEKS LATER', 'Recovered'].map((text) => screen.getByText(text));

    order.slice(1).forEach((node, i) => {
      expect(order[i]!.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    expect(container.querySelector('.welcome-vf')).toHaveAttribute('aria-hidden', 'true'); // the viewfinder is not read out
  });

  it('shows the demo error under the heading when the demo is off', async () => {
    server.use(http.post('/api/auth/demo', () => HttpResponse.json({}, { status: 404 })));
    renderWelcome();

    await userEvent.click(screen.getByRole('button', { name: 'Try it with a demo garden' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The demo is not available right now.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try it with a demo garden' })).toBeEnabled();
  });

  it('says it is starting the demo while it works, and blocks a second tap', async () => {
    let release = () => {};
    server.use(
      http.post('/api/auth/demo', async () => {
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json({}, { status: 404 });
      }),
    );
    renderWelcome();

    await userEvent.click(screen.getByRole('button', { name: 'Try it with a demo garden' }));

    expect(await screen.findByRole('button', { name: 'Starting the demo…' })).toBeDisabled();
    release();
  });
});

describe('WelcomeScreen: the timed sequence', () => {
  it('is CSS only: no timers, and nothing is blocked while it plays', () => {
    vi.useFakeTimers();
    const { container, unmount } = renderWelcome();

    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector('[inert]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try it with a demo garden' })).toBeEnabled(); // tappable at the first frame

    unmount(); // tapping a button mid-way unmounts it: nothing is left running
    expect(vi.getTimerCount()).toBe(0);
  });

  it('plays in order: card 1, the heading, one scan, "Yellow leaves", card 2, "Recovered"', () => {
    const { container } = renderWelcome();
    const delays = {
      card1: delayOf(container.querySelectorAll('.welcome-rise')[0]!),
      yellow: delayOf(screen.getByText('Yellow leaves').closest('.welcome-pop')),
      card2: delayOf(container.querySelectorAll('.welcome-rise')[1]!),
      recovered: delayOf(screen.getByText('Recovered').closest('.welcome-pop')),
      heading: delayOf(screen.getByRole('heading', { level: 1 }).parentElement),
    };
    expect(delays).toEqual({ card1: '0ms', heading: '400ms', yellow: '2100ms', card2: '2900ms', recovered: '3500ms' });

    // The scan runs once, from 500 ms for 1.6 s: it is over when "Yellow leaves" pops in.
    expect(welcomeCss).toMatch(/\.welcome-vf \.splash-scan \{[^}]*animation: welcome-scan 1\.6s ease-in-out 500ms 1 both;/);
    expect(500 + 1600).toBeLessThanOrEqual(2100);
    // Each pill pops after the card it sits on is in place; the second card comes after the first pill.
    expect(2100).toBeLessThan(2900);
    expect(2900 + 600).toBeLessThanOrEqual(3500);
  });

  it('shows the final state with no animation under reduced motion', () => {
    expect(welcomeCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.welcome-rise,\s*\.welcome-pop \{\s*animation: none;/);
    // The band too: the welcome scan rule is more specific than the shared one, so it is switched off here as well.
    expect(welcomeCss).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.welcome-vf \.splash-scan \{\s*animation: none;\s*opacity: 0;/);
  });

  it('every element is in its final state by default; the keyframes only say where it starts', () => {
    expect(welcomeCss).toMatch(/@keyframes welcome-rise \{\s*from \{\s*opacity: 0;\s*transform: translateY\(14px\);\s*\}\s*\}/);
    expect(welcomeCss).toMatch(/@keyframes welcome-pop \{\s*from \{\s*opacity: 0;\s*transform: scale\(0\.2\);/);
    expect(welcomeCss).toMatch(/\.welcome-rise \{\s*animation: welcome-rise 600ms ease-out var\(--welcome-delay, 0ms\) both;/);
  });
});

describe('WelcomeScreen: small screens and the look', () => {
  it('lets the page scroll when the content does not fit, and scales the cards with the screen height', () => {
    const { container } = renderWelcome();

    expect(container.querySelector('main')).toHaveClass('min-h-dvh', 'flex-col'); // grows instead of cutting off
    expect(cardsSource).toContain('h-[clamp(16.25rem,45dvh,23.75rem)]'); // 260px up to 380px, 45% of the screen between
  });

  it('uses design tokens only: no hex, rgb or white/black in the components or the welcome CSS', () => {
    for (const source of [cardsSource, screenSource, welcomeCss]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/\b(?:rgb|rgba|hsl|oklch)\(/);
      expect(source).not.toMatch(/\b(?:bg|text|border|from|to|via)-(?:white|black)\b/);
    }
  });
});
