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

  it('gives the name up to two lines, and the species and the room a line each', () => {
    render(
      <MemoryRouter>
        <PlantCard
          plant={makePlant({ nickname: 'Madagascar dragon tree', speciesLabel: 'Dracaena marginata' })}
          roomName="Living room"
        />
      </MemoryRouter>,
    );

    const name = screen.getByText('Madagascar dragon tree').closest('strong')!;
    const species = screen.getByText('Dracaena marginata').parentElement!;
    const room = screen.getByText('Living room').parentElement!;
    expect(name).toHaveClass('line-clamp-2');
    // Three separate lines: a long species name cannot cut the room off.
    expect(new Set([name, species, room]).size).toBe(3);
    expect(species).toHaveClass('truncate');
    expect(room).toHaveClass('truncate');
    expect(species.parentElement).toBe(room.parentElement);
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
      const link = container.querySelector('a')!;
      unmount();
      return ['aspect-[5/6]', 'rounded-card', 'overflow-hidden', 'block'].map((c) =>
        link.classList.contains(c),
      );
    };

    const all = [true, true, true, true];
    expect(shape(makePlant({ nickname: 'Monty', photoUrl: '/p.jpg' }), 'Living room')).toEqual(all);
    expect(shape(makePlant({ nickname: null, photoUrl: null }))).toEqual(all);
    expect(shape(makePlant({ nickname: 'Monty', photoUrl: null }), 'Kitchen')).toEqual(all);
  });

  it('puts white text on a gradient over a photo', () => {
    const { container } = render(
      <MemoryRouter>
        <PlantCard plant={makePlant({ photoUrl: '/p.jpg' })} roomName="Kitchen" />
      </MemoryRouter>,
    );

    expect(container.querySelector('.bg-gradient-to-t')).toBeInTheDocument();
    expect(container.querySelector('.text-white')).toBeInTheDocument();
  });

  it('is a light soft-green tile with a leaf and dark text, and no gradient, without a photo', () => {
    const { container } = render(
      <MemoryRouter>
        <PlantCard plant={makePlant({ photoUrl: null })} roomName="Kitchen" />
      </MemoryRouter>,
    );

    expect(container.querySelector('.bg-gradient-to-t')).not.toBeInTheDocument();
    expect(container.querySelector('.text-white')).not.toBeInTheDocument();
    expect(container.querySelector('a')).toHaveClass('bg-accent');
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelector('strong')!.parentElement).toHaveClass('text-foreground');
  });

  it('keeps Hebrew names, species and rooms in their own <bdi>, so the text around them keeps its order', () => {
    render(
      <MemoryRouter>
        <PlantCard
          plant={makePlant({ nickname: 'מונטי', speciesLabel: 'מונסטרה' })}
          roomName="סלון"
        />
      </MemoryRouter>,
    );

    for (const text of ['מונטי', 'מונסטרה', 'סלון']) {
      expect(screen.getByText(text).tagName).toBe('BDI');
    }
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
