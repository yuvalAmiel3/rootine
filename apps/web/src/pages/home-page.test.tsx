import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { testUser } from '@/test/handlers';
import { kitchen, livingRoom, makePlant, samplePlants } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { HomePage } from './home-page';

describe('HomePage', () => {
  it('shows a loading state, then the plants with their species and room', async () => {
    renderWithClient(<HomePage />);

    expect(screen.getByRole('heading', { name: 'Your plants' })).toBeVisible();
    expect(screen.getByRole('status', { name: 'Loading your plants' })).toBeVisible();

    expect(await screen.findByText('Monty')).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);

    const monty = screen.getByRole('link', { name: /Monty/ });
    expect(within(monty).getByText('Monstera')).toBeVisible();
    expect(within(monty).getByText('Living room')).toBeVisible();
    const zed = screen.getByRole('link', { name: /Zed/ });
    expect(within(zed).getByText('Bedroom')).toBeVisible();
  });

  it('greets the signed-in user by first name, with the profile avatar and no date', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ user: { ...testUser, displayName: 'Ada Lovelace' } }),
      ),
    );
    renderWithClient(<HomePage />);

    // The avatar only shows once the user has loaded.
    await screen.findByRole('link', { name: 'Open profile' });
    const hello = screen.getByText(/^Good (morning|afternoon|evening)/);
    expect(hello).toHaveTextContent(/^Good (morning|afternoon|evening), Ada$/);
    expect(within(hello).getByText('Ada').tagName).toBe('BDI');
    // One line: it truncates instead of wrapping.
    expect(hello).toHaveClass('truncate');
    // No date above the greeting (the app speaks in relative times, not calendar dates).
    expect(screen.queryByText(/\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b\s+\d{1,2}\b/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open profile' })).toHaveAttribute('href', '/profile');
  });

  it('keeps a real heading, with the greeting above it', async () => {
    renderWithClient(<HomePage />);

    const heading = screen.getByRole('heading', { level: 1, name: 'Your plants' });
    expect(heading).toBeVisible();
    expect(heading.previousElementSibling).toHaveTextContent(/^Good (morning|afternoon|evening)/);
    expect(await screen.findByText('Monty')).toBeVisible();
  });

  it('puts the total on "All" and the room\'s plants on its chip, in a badge', async () => {
    renderWithClient(<HomePage />);

    expect(await screen.findByRole('button', { name: 'All 6' })).toBeVisible();
    expect(within(screen.getByRole('button', { name: 'Kitchen 2' })).getByText('2')).toBeVisible();
  });

  it('shows the name, then the species and the room on one line, on each card', async () => {
    renderWithClient(<HomePage />);

    const monty = await screen.findByRole('link', { name: /Monty/ });
    expect(monty).toHaveTextContent('Monty');
    expect(monty).toHaveTextContent('Monstera · Living room');
  });

  it('has no extra scan button with plants: the raised button of the nav is the way to scan', async () => {
    renderWithClient(<HomePage />);

    await screen.findByText('Monty');
    expect(screen.queryByRole('link', { name: 'Scan a plant' })).not.toBeInTheDocument();
  });

  it('links each card to its plant', async () => {
    renderWithClient(<HomePage />);

    const fig = await screen.findByRole('link', { name: /Fig/ });

    expect(fig).toHaveAttribute('href', '/plants/p-fig');
  });

  it('shows a placeholder tile, not a broken image, while a plant has no photo', async () => {
    renderWithClient(<HomePage />);

    await screen.findByText('Monty');

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows the photo when a plant has one', async () => {
    server.use(
      http.get('/api/plants', () =>
        HttpResponse.json({
          items: [makePlant({ photoUrl: 'https://example.com/monty.jpg' })],
        }),
      ),
    );
    renderWithClient(<HomePage />);

    const img = await screen.findByRole('img', { name: 'Monty, Monstera' });

    expect(img).toHaveAttribute('src', 'https://example.com/monty.jpg');
  });

  it('shows the empty state: the box, the three steps and a wide scan button; no chips, no search', async () => {
    server.use(http.get('/api/plants', () => HttpResponse.json({ items: [] })));
    renderWithClient(<HomePage />);

    expect(await screen.findByRole('heading', { name: 'Add your first plant' })).toBeVisible();
    const steps = screen.getAllByRole('listitem').map((step) => step.textContent);
    expect(steps).toEqual([
      '1Snap your plantOr pick a photo you already have',
      '2We identify itAnd check how it looks today',
      '3We remember itNext photo, we show you what changed',
    ]);
    expect(screen.getByRole('link', { name: 'Scan a plant' })).toHaveAttribute('href', '/plants/new');
    expect(screen.getByRole('link', { name: 'Scan a plant' })).toHaveClass('w-full');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument();
  });

  it('shows an error with a Retry button, and recovers', async () => {
    server.use(
      http.get('/api/plants', () => HttpResponse.json({}, { status: 500 }), { once: true }),
    );
    renderWithClient(<HomePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your plants');
    expect(screen.queryByText('Add your first plant')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Monty')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('still shows the plants when the rooms cannot be loaded', async () => {
    server.use(http.get('/api/rooms', () => HttpResponse.json({}, { status: 500 })));
    renderWithClient(<HomePage />);

    expect(await screen.findByText('Monty')).toBeVisible();
    expect(screen.getAllByRole('listitem')).toHaveLength(samplePlants.length);
    expect(screen.queryByText('Living room')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

// Shows the address, so tests can check that the filters are kept in it.
function LocationProbe() {
  return <p aria-label="address">{useLocation().search}</p>;
}
const address = () => screen.getByLabelText('address').textContent;
const plantNames = () =>
  screen.queryAllByRole('listitem').map((card) => card.querySelector('strong')?.textContent);
const renderHome = (route = '/') =>
  renderWithClient(
    <>
      <HomePage />
      <LocationProbe />
    </>,
    { route },
  );

describe('HomePage room chips', () => {
  it('shows "All" and one chip per room with its plant count', async () => {
    renderHome();

    expect(await screen.findByRole('button', { name: 'Living room 2' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Bedroom 2' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Kitchen 2' })).toBeVisible();
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters by room when a chip is clicked, and "All" shows everything again', async () => {
    renderHome();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Kitchen 2' }));

    await waitFor(() => expect(plantNames()).toEqual(['Pothos', 'Pepper']));
    expect(screen.getByRole('button', { name: 'Kitchen 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'false');
    expect(address()).toBe(`?room=${kitchen.id}`);

    await user.click(screen.getByRole('button', { name: /^All/ }));

    await waitFor(() => expect(plantNames()).toHaveLength(6));
    expect(address()).toBe('');
  });

  it('starts filtered when the address has a room', async () => {
    renderHome(`/?room=${livingRoom.id}`);

    await waitFor(() => expect(plantNames()).toEqual(['Monty', 'Fig']));
    expect(await screen.findByRole('button', { name: 'Living room 2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('ignores a room in the address that is not an id, instead of asking the API', async () => {
    renderHome('/?room=nope');

    await waitFor(() => expect(plantNames()).toHaveLength(6));
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('only offers "All" when the rooms cannot be loaded, and still shows the plants', async () => {
    server.use(http.get('/api/rooms', () => HttpResponse.json({}, { status: 500 })));
    renderHome();

    await waitFor(() => expect(plantNames()).toHaveLength(6));
    // No room chips, just All and the way to add a room.
    expect(screen.getAllByRole('button', { name: /./ }).map((b) => b.textContent)).toEqual(['All6', '+ New room']);
    expect(screen.getByRole('button', { name: /^All/ })).toBeVisible();
  });
});

describe('HomePage search', () => {
  it('filters by what is typed, keeps it in the address, and leaves the room counts alone', async () => {
    renderHome();
    const user = userEvent.setup();

    await user.type(await screen.findByRole('searchbox', { name: 'Search your plants' }), 'fig');

    await waitFor(() => expect(plantNames()).toEqual(['Fig']));
    expect(address()).toBe('?q=fig');
    expect(screen.getByRole('button', { name: 'Living room 2' })).toBeVisible();

    await user.clear(screen.getByRole('searchbox'));

    await waitFor(() => expect(plantNames()).toHaveLength(6));
    expect(address()).toBe('');
  });

  it('starts with the search from the address filled in', async () => {
    renderHome('/?q=pot');

    expect(await screen.findByRole('searchbox')).toHaveValue('pot');
    await waitFor(() => expect(plantNames()).toEqual(['Pothos']));
  });

  it('combines the room and the search, and a chip click keeps the search', async () => {
    renderHome('/?q=pe');
    const user = userEvent.setup();
    await waitFor(() => expect(plantNames()).toEqual(['Pepper']));

    await user.click(await screen.findByRole('button', { name: 'Kitchen 2' }));

    await waitFor(() => expect(address()).toBe(`?q=pe&room=${kitchen.id}`));
    expect(screen.getByRole('searchbox')).toHaveValue('pe');
    await waitFor(() => expect(plantNames()).toEqual(['Pepper']));
  });

  it('says nothing matches, and "Clear filters" brings everything back', async () => {
    renderHome(`/?room=${kitchen.id}&q=monstera`);
    const user = userEvent.setup();

    expect(await screen.findByText('No plants match.')).toBeVisible();
    expect(screen.queryByText('Add your first plant')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => expect(plantNames()).toHaveLength(6));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(address()).toBe('');
  });
});
