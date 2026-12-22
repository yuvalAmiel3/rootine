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

  it('writes the species and the room on one line under the name', () => {
    render(
      <MemoryRouter>
        <PlantCard
          plant={makePlant({ nickname: 'Monty', speciesLabel: 'Monstera' })}
          roomName="Living room"
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Monty')).toBeVisible();
    expect(screen.getByText('Monstera').parentElement).toHaveTextContent('Monstera · Living room');
  });

  it('shows only the room under a name that is the species', () => {
    render(
      <MemoryRouter>
        <PlantCard
          plant={makePlant({ nickname: null, speciesLabel: 'Monstera' })}
          roomName="Living room"
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Monstera')).toHaveLength(1);
    expect(screen.getByText('Living room')).toHaveTextContent(/^Living room$/);
  });

  it('has the same shape with or without a nickname, a room or a photo', () => {
    const shape = (plant: ReturnType<typeof makePlant>, roomName?: string) => {
      const { container, unmount } = render(
        <MemoryRouter>
          <PlantCard plant={plant} roomName={roomName} />
        </MemoryRouter>,
      );
      const classes = container.querySelector('a')!.className;
      unmount();
      return classes;
    };

    const full = shape(makePlant({ nickname: 'Monty', photoUrl: '/p.jpg' }), 'Living room');
    expect(full).toContain('aspect-[5/6]');
    expect(shape(makePlant({ nickname: null, photoUrl: null }))).toBe(full);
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
