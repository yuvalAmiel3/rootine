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

  it('gives the name up to two lines, and puts the species and the room on one quiet line', () => {
    render(
      <MemoryRouter>
        <PlantCard
          plant={makePlant({ nickname: 'Madagascar dragon tree', speciesLabel: 'Dracaena marginata' })}
          roomName="Living room"
        />
      </MemoryRouter>,
    );

    const name = screen.getByText('Madagascar dragon tree').closest('strong')!;
    const detail = screen.getByText('Dracaena marginata').parentElement!;
    expect(name).toHaveClass('line-clamp-2');
    expect(detail).toHaveTextContent('Dracaena marginata · Living room');
    expect(detail).toHaveClass('truncate'); // a long species cannot wrap and push the cards apart
    expect(screen.getByText('Living room').parentElement).toBe(detail);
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

  it('has the same photo height with or without a nickname, a room or a photo', () => {
    const photoHeight = (plant: ReturnType<typeof makePlant>, roomName?: string) => {
      const { container, unmount } = render(
        <MemoryRouter>
          <PlantCard plant={plant} roomName={roomName} />
        </MemoryRouter>,
      );
      const photo = container.querySelector('a')!.firstElementChild!;
      unmount();
      return ['h-37', 'w-full'].map((c) => photo.classList.contains(c));
    };

    const all = [true, true];
    expect(photoHeight(makePlant({ nickname: 'Monty', photoUrl: '/p.jpg' }), 'Living room')).toEqual(all);
    expect(photoHeight(makePlant({ nickname: null, photoUrl: null }))).toEqual(all);
    expect(photoHeight(makePlant({ nickname: 'Monty', photoUrl: null }), 'Kitchen')).toEqual(all);
  });

  it('is a white card with the photo on top and the text under it, never on the photo', () => {
    const { container } = render(
      <MemoryRouter>
        <PlantCard plant={makePlant({ photoUrl: '/p.jpg' })} roomName="Kitchen" />
      </MemoryRouter>,
    );

    const card = container.querySelector('a')!;
    expect(card).toHaveClass('bg-card', 'rounded-card', 'overflow-hidden');
    expect(card.firstElementChild!.tagName).toBe('IMG');
    expect(container.querySelector('.bg-gradient-to-t')).not.toBeInTheDocument();
    expect(container.querySelector('.text-white')).not.toBeInTheDocument();
    expect(card.querySelector('img')!.parentElement).toBe(card);
    expect(container.querySelector('strong')!.parentElement).not.toContainElement(card.querySelector('img'));
  });

  it('shows a soft-green tile with a leaf where the photo would be, without a photo', () => {
    const { container } = render(
      <MemoryRouter>
        <PlantCard plant={makePlant({ photoUrl: null })} roomName="Kitchen" />
      </MemoryRouter>,
    );

    const tile = container.querySelector('a')!.firstElementChild!;
    expect(tile).toHaveClass('bg-secondary', 'h-37');
    expect(tile.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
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
