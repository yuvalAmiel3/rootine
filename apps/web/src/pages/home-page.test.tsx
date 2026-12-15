import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makePlant, samplePlants } from '@/test/fixtures';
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

  it('shows an empty state with a way to add the first plant', async () => {
    server.use(http.get('/api/plants', () => HttpResponse.json({ items: [] })));
    renderWithClient(<HomePage />);

    expect(await screen.findByRole('heading', { name: 'Add your first plant' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Add a plant' })).toHaveAttribute('href', '/plants/new');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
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
