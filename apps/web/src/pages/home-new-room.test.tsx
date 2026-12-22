import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeRoom, sampleRooms } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { server } from '@/test/server';
import { HomePage } from './home-page';

function fakeRooms(duplicate = false) {
  const rooms = [...sampleRooms];
  server.use(
    http.get('/api/rooms', () => HttpResponse.json({ items: rooms })),
    http.post('/api/rooms', async ({ request }) => {
      if (duplicate) return HttpResponse.json({ message: 'exists' }, { status: 409 });
      const { name } = (await request.json()) as { name: string };
      const room = makeRoom({ id: '99999999-9999-4999-8999-999999999999', name, plantCount: 0 });
      rooms.push(room);
      return HttpResponse.json({ room }, { status: 201 });
    }),
  );
}

describe('HomePage room chips with right-to-left names', () => {
  it('keeps the room name in its own <bdi>, so the count stays after it ("סלון · 3", not "3 · סלון")', async () => {
    server.use(
      http.get('/api/rooms', () =>
        HttpResponse.json({ items: [makeRoom({ id: '11111111-1111-4111-8111-111111111111', name: 'סלון', plantCount: 3 })] }),
      ),
    );
    renderWithClient(<HomePage />);

    const chip = await screen.findByRole('button', { name: 'סלון · 3' });
    expect(within(chip).getByText('סלון').tagName).toBe('BDI');
    // The " · 3" is outside the isolate: it follows the page's own direction.
    expect(chip.querySelector('bdi')!.nextSibling!.textContent).toBe(' · ');
    expect(chip).toHaveTextContent('סלון · 3');
  });
});

describe('HomePage "+ New room" chip', () => {
  it('adds a room, which then shows up as a chip with 0 plants', async () => {
    fakeRooms();
    const user = userEvent.setup();
    renderWithClient(<HomePage />);

    await user.click(await screen.findByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Office');
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('button', { name: 'Office · 0' })).toBeVisible();
    expect(screen.queryByLabelText('New room name')).not.toBeInTheDocument();
  });

  it('Cancel closes the box without adding anything', async () => {
    let posts = 0;
    server.use(http.post('/api/rooms', () => (posts++, HttpResponse.json({}, { status: 500 }))));
    const user = userEvent.setup();
    renderWithClient(<HomePage />);

    await user.click(await screen.findByRole('button', { name: '+ New room' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('New room name')).not.toBeInTheDocument();
    expect(posts).toBe(0);
  });

  it('says so when the name is already taken, and keeps the box open', async () => {
    fakeRooms(true);
    const user = userEvent.setup();
    renderWithClient(<HomePage />);

    await user.click(await screen.findByRole('button', { name: '+ New room' }));
    await user.type(screen.getByLabelText('New room name'), 'Kitchen');
    await user.click(screen.getByRole('button', { name: 'Add room' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already have a room');
    expect(screen.getByLabelText('New room name')).toHaveValue('Kitchen');
  });
});
