import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { makePlant } from '@/test/fixtures';
import { PlantCard } from './plant-card';

const renderCard = (plant = makePlant()) =>
  render(
    <MemoryRouter>
      <PlantCard plant={plant} />
    </MemoryRouter>,
  );

describe('PlantCard', () => {
  it('shows the nickname with the species under it', () => {
    renderCard(makePlant({ nickname: 'Monty', speciesLabel: 'Monstera' }));

    expect(screen.getByText('Monty')).toBeVisible();
    expect(screen.getByText('Monstera')).toBeVisible();
  });

  it('shows the species as the name, once, when there is no nickname', () => {
    renderCard(makePlant({ nickname: null, speciesLabel: 'Monstera' }));

    expect(screen.getAllByText('Monstera')).toHaveLength(1);
  });

  it('describes a plant photo with both names, or just the species', () => {
    const { unmount } = renderCard(
      makePlant({ nickname: 'Monty', speciesLabel: 'Monstera', photoUrl: '/p.jpg' }),
    );
    expect(screen.getByRole('img', { name: 'Monty, Monstera' })).toBeVisible();
    unmount();

    renderCard(makePlant({ nickname: null, speciesLabel: 'Monstera', photoUrl: '/p.jpg' }));
    expect(screen.getByRole('img', { name: 'Monstera' })).toBeVisible();
  });
});
