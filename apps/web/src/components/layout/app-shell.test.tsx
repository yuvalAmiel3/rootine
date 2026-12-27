import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { testUser } from '@/test/handlers';
import { kitchen } from '@/test/fixtures';
import { hello } from '@/test/hello';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';

const signedIn = () =>
  server.use(http.get('/api/auth/me', () => HttpResponse.json({ user: testUser })));

// The shell's own header sits right before <main>; Home's greeting header is inside it.
const shellHeader = () => screen.getByRole('main').previousElementSibling as HTMLElement | null;
const nav = () => screen.getByRole('navigation', { name: 'Main navigation' });

describe('App shell', () => {
  it('shows the header with the avatar and the bottom nav on the home screen', async () => {
    signedIn();
    renderWithClient(<App />);

    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open profile' })).toHaveTextContent('A');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Identify a plant from a photo' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ask' })).not.toHaveAttribute('aria-current');
  });

  it('has one profile avatar on Home (in the greeting) and one in the header of the other tabs', async () => {
    signedIn();
    renderWithClient(<App />);
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Your jungle' });

    expect(screen.getAllByRole('link', { name: 'Open profile' })).toHaveLength(1);
    expect(shellHeader()).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Ask' }));
    expect(screen.getAllByRole('link', { name: 'Open profile' })).toHaveLength(1);
    expect(within(shellHeader()!).getByText('Rootine')).toBeVisible();
  });

  it('the nav pill is solid white, so photos scrolling under it do not show through', async () => {
    signedIn();
    renderWithClient(<App />);
    await screen.findByRole('heading', { name: 'Your jungle' });

    const pill = nav().firstElementChild!;
    expect(pill).toHaveClass('bg-card');
    expect(pill.className).not.toMatch(/bg-\S+\/\d|backdrop-blur/);
    expect(screen.getByRole('link', { name: 'Home' }).className).not.toMatch(/bg-\S+\/\d/);
  });

  it('tints the whole slot of the current tab and fills its icon; the other tab has neither', async () => {
    signedIn();
    renderWithClient(<App />);
    await screen.findByRole('heading', { name: 'Your jungle' });

    const home = screen.getByRole('link', { name: 'Home' });
    const ask = screen.getByRole('link', { name: 'Ask' });

    // The link itself is the slot, so the tint fills it evenly (not a smaller pill inside it).
    expect(home).toHaveClass('flex-1', 'bg-secondary');
    expect(home.querySelector('svg')).toHaveClass('fill-current');
    expect(ask).toHaveClass('flex-1');
    expect(ask).not.toHaveClass('bg-secondary');
    expect(ask.querySelector('svg')).not.toHaveClass('fill-current');
  });

  it('moves between Home and Ask, marking the current tab', async () => {
    signedIn();
    renderWithClient(<App />);
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Your jungle' });

    await user.click(screen.getByRole('link', { name: 'Ask' }));
    expect(screen.getByRole('heading', { name: 'Ask Rootine' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ask' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');

    await user.click(screen.getByRole('link', { name: 'Home' }));
    expect(screen.getByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it('the round button opens Add plant and asks for the photo picker right away', async () => {
    signedIn();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderWithClient(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Identify a plant from a photo' }));

    expect(await screen.findByRole('heading', { name: 'Add a plant' })).toBeVisible();
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText('Photo to identify')).toBeInTheDocument();
    click.mockRestore();
  });

  it('the round button opens the picker once under StrictMode, and again only for a new tap, not after going back', async () => {
    signedIn();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderWithClient(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Identify a plant from a photo' }));
    await screen.findByRole('heading', { name: 'Add a plant' });
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Go back' }));
    await screen.findByRole('heading', { name: 'Your jungle' });
    expect(click).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('link', { name: 'Identify a plant from a photo' }));
    await screen.findByRole('heading', { name: 'Add a plant' });
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2));
    click.mockRestore();
  });

  it('opens the profile from the avatar, without the bottom nav, and goes back', async () => {
    signedIn();
    renderWithClient(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Open profile' }));

    expect(screen.getByText(hello('Ada'))).toBeVisible();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Go back' }));
    expect(await screen.findByRole('heading', { name: 'Your jungle' })).toBeVisible();
    expect(nav()).toBeVisible();
  });

  it('shows a not-found page, with the nav, for an unknown address', async () => {
    signedIn();
    renderWithClient(<App />, { route: '/nope' });

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'Back to your plants' }));
    expect(screen.getByRole('heading', { name: 'Your jungle' })).toBeVisible();
  });

  it('sends signed-out visitors to the welcome screen, whatever address they open', async () => {
    renderWithClient(<App />, { route: '/profile' });

    expect(await screen.findByRole('heading', { name: 'Your plants, remembered.' })).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();
  });
  it('resets the search and room filters when the Home tab is tapped', async () => {
    signedIn();
    renderWithClient(<App />, { route: '/?q=fig' });
    const user = userEvent.setup();
    expect(await screen.findByRole('searchbox')).toHaveValue('fig');
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));

    await user.click(screen.getByRole('link', { name: 'Home' }));

    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue(''));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(6));
  });

  it('opens a plant from the grid, without the nav, and Back keeps the room filter', async () => {
    signedIn();
    renderWithClient(<App />, { route: `/?room=${kitchen.id}` });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: /Pothos/ }));

    expect(await screen.findByRole('heading', { name: 'Pothos' })).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(await screen.findByRole('button', { name: 'Kitchen · 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  });

});
