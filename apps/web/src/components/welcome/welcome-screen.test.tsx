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
    expect(delays).toEqual({ card1: '0ms', heading: '400ms', yellow: '2300ms', card2: '2900ms', recovered: '3500ms' });

    // The scan runs once, from 500 ms for 1.6 s; the corners then fade for 200 ms; only then does
    // "Yellow leaves" pop in.
    expect(welcomeCss).toMatch(/\.welcome-vf \.splash-scan \{[^}]*animation: welcome-scan 1\.6s ease-in-out 500ms 1 both;/);
    expect(welcomeCss).toMatch(/\.welcome-vf \.splash-corner \{[^}]*animation: welcome-corners 200ms ease-out 2100ms 1 both;/);
    expect(500 + 1600).toBeLessThanOrEqual(2100); // the corners start when the band is done
    expect(2100 + 200).toBeLessThanOrEqual(2300); // and are gone when the pill starts
    // Each pill pops after the card it sits on is in place; the second card comes after the first pill.
    expect(2300).toBeLessThan(2900);
    expect(2900 + 600).toBeLessThanOrEqual(3500);
  });

  it('shows the final state with no animation under reduced motion', () => {
    expect(welcomeCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.welcome-rise,\s*\.welcome-pop \{\s*animation: none;/);
    // The band too: the welcome scan rule is more specific than the shared one, so it is switched off here as well.
    expect(welcomeCss).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.welcome-vf \.splash-scan \{\s*animation: none;\s*opacity: 0;/);
  });

  it('the viewfinder corners fade out after the scan, and are gone in the final state', () => {
    // Normal style: no corners (the final state, as on the result photo); the animation shows them first.
    expect(welcomeCss).toMatch(/\.welcome-vf \.splash-corner \{\s*opacity: 0;\s*animation: welcome-corners 200ms ease-out 2100ms 1 both;/);
    expect(welcomeCss).toMatch(/@keyframes welcome-corners \{\s*from \{\s*opacity: 1;\s*\}\s*\}/);
    // Reduced motion: no animation, so the corners stay at opacity 0.
    expect(welcomeCss).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.welcome-vf \.splash-corner \{\s*animation: none;/);
  });

  it('every element is in its final state by default; the keyframes only say where it starts', () => {
    expect(welcomeCss).toMatch(/@keyframes welcome-rise \{\s*from \{\s*opacity: 0;\s*transform: translateY\(14px\);\s*\}\s*\}/);
    expect(welcomeCss).toMatch(/@keyframes welcome-pop \{\s*from \{\s*opacity: 0;\s*transform: scale\(0\.2\);/);
    expect(welcomeCss).toMatch(/\.welcome-rise \{\s*animation: welcome-rise 600ms ease-out var\(--welcome-delay, 0ms\) both;/);
  });
});

describe('WelcomeScreen: small screens and the look', () => {
  // jsdom has no layout, so these check the classes that make it fit; the real sizes were measured in a browser.
  describe('fitting the visible height', () => {
    it('is exactly the visible height (100dvh, which leaves out a browser\'s bars), not at least that tall', () => {
      const { container } = renderWelcome();
      const main = container.querySelector('main')!;

      expect(main).toHaveClass('h-dvh', 'flex-col', 'overflow-y-auto'); // scrolls only as a last resort
      expect(main).not.toHaveClass('min-h-dvh');
      expect(main.className).not.toMatch(/\bmin-h-(?:screen|dvh|svh)\b/);
    });

    it('gives the photo area the height that is left, between 152 and 380 px, and keeps the text and buttons their size', () => {
      const { container } = renderWelcome();
      const area = container.querySelector('.welcome-rise')!.parentElement!;
      const heading = screen.getByRole('heading', { level: 1 }).parentElement!;
      const buttons = screen.getByRole('button', { name: 'Try it with a demo garden' }).parentElement!;

      expect(area).toHaveClass('flex-1', 'min-h-[9.5rem]', 'max-h-[23.75rem]', '[container-type:size]');
      expect(area).not.toHaveClass('shrink-0'); // it is the part that gives way
      expect(area.className).not.toMatch(/(?<![-\w])h-\[/); // no fixed height of its own
      expect(heading).toHaveClass('shrink-0');
      expect(buttons).toHaveClass('shrink-0');
    });

    it('sizes the cards from the area (container units), so they shrink with it and keep their shape', () => {
      const { container } = renderWelcome();
      const [first, second] = container.querySelectorAll('.welcome-rise');

      expect(first).toHaveClass('left-0', 'h-[78.95cqh]', 'w-[62cqw]');
      expect(second).toHaveClass('right-0', 'top-[18.42cqh]', 'h-[78.95cqh]', 'w-[56cqw]');
      expect(cardsSource).not.toMatch(/dvh/); // not tied to the window: to the space that is left
      expect(cardsSource).not.toMatch(/h-\[\d+(?:\.\d+)?%\]/); // no percent heights of a box that has none of its own
    });

    it('keeps the bottom safe area, and the top one, on every size', () => {
      const { container } = renderWelcome();
      const classes = container.querySelector('main')!.className;

      expect(classes).toContain('pb-[calc(env(safe-area-inset-bottom)+1rem)]');
      expect(classes).toContain('[@media(min-height:760px)]:pb-[max(env(safe-area-inset-bottom),2.125rem)]');
      expect(classes).toContain('pt-[calc(env(safe-area-inset-top)+1rem)]');
    });

    it('has a short gap between the cards and the heading, and a bigger one only on tall screens', () => {
      renderWelcome();
      const heading = screen.getByRole('heading', { level: 1 }).parentElement!;

      expect(heading).toHaveClass('mt-2', '[@media(min-height:760px)]:mt-5');
    });
  });

  describe('the cards overlap at every size', () => {
    it('are fixed shares of the area width, one at each side, that add up to more than all of it', () => {
      const { container } = renderWelcome();
      const [first, second] = container.querySelectorAll('.welcome-rise');
      const share = (el: Element) => Number(/(?:^|\s)w-\[(\d+(?:\.\d+)?)cqw\]/.exec(el.className)?.[1]);

      // Widths come from the area's width alone, never from its height (no min(), no cqh in a width):
      // a short area changes their height, not how much they overlap.
      expect(first.className).not.toMatch(/(?:^|\s)w-\[[^\]]*cqh/);
      expect(second.className).not.toMatch(/(?:^|\s)w-\[[^\]]*cqh/);
      expect(first).toHaveClass('left-0');
      expect(second).toHaveClass('right-0');
      expect(share(first) + share(second)).toBeGreaterThan(100); // so they overlap, by this much:
      expect(share(first) + share(second) - 100).toBeCloseTo(18);
    });

    it('crop the photos instead of shrinking them to keep their shape (object-cover), and neither card is hidden', () => {
      const { container } = renderWelcome();
      container.querySelectorAll('img').forEach((photo) => expect(photo).toHaveClass('object-cover', 'size-full'));
    });
  });

  describe('the pills sit the same distance from the bottom of their card, at any card size', () => {
    it('"Yellow leaves" is placed inside the first card, from its bottom, like "Recovered" in the second', () => {
      const { container } = renderWelcome();
      const [first, second] = container.querySelectorAll('.welcome-rise');
      const yellow = screen.getByText('Yellow leaves').closest('.welcome-pop')!;
      const recovered = screen.getByText('Recovered').closest('.welcome-pop')!;

      expect(first).toContainElement(yellow as HTMLElement); // moves and shrinks with its card
      expect(second).toContainElement(recovered as HTMLElement);
      expect(yellow).toHaveClass('bottom-[1.125rem]', 'left-3.5');
      expect(recovered).toHaveClass('bottom-[1.125rem]', 'right-3.5');
      // Nothing is placed from a percentage of the area any more.
      expect(yellow.className).not.toMatch(/%/);
      expect(recovered.className).not.toMatch(/%/);
    });
  });

  it('uses design tokens only: no hex, rgb or white/black in the components or the welcome CSS', () => {
    for (const source of [cardsSource, screenSource, welcomeCss]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/\b(?:rgb|rgba|hsl|oklch)\(/);
      expect(source).not.toMatch(/\b(?:bg|text|border|from|to|via)-(?:white|black)\b/);
    }
  });
});
