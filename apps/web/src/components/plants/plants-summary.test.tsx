import { screen, waitFor} from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithClient } from '@/test/render';
import { PlantsSummary } from './plants-summary';
import { http, HttpResponse } from 'msw';
import { makePlant, makeRoom } from '@/test/fixtures';
import { server } from '@/test/server';

describe('PlantsSummary', () => {
  it('shows the number of plants and rooms', async () => {
    renderWithClient(<PlantsSummary />);

    expect(await screen.findByText('6 plants · 3 rooms')).toBeInTheDocument();
  });

  it('uses the singular for one plant and one room', async () => {
    server.use(
      http.get('/api/plants', () => HttpResponse.json({ items: [makePlant()] })),
      http.get('/api/rooms', () => HttpResponse.json({ items: [makeRoom()] })),
    );
    renderWithClient(<PlantsSummary />);

    expect(await screen.findByText('1 plant · 1 room')).toBeInTheDocument();
  });

  it('counts a plant that has no room', async () => {
    server.use(
      http.get('/api/plants', () =>
        HttpResponse.json({
          items: [makePlant(), makePlant({ id: 'p-zed', nickname: 'Zed', roomId: null })],
        }),
      ),
      http.get('/api/rooms', () => HttpResponse.json({ items: [makeRoom({ plantCount: 1 })] })),
    );
    renderWithClient(<PlantsSummary />);

    expect(await screen.findByText('2 plants · 1 room')).toBeInTheDocument();
  });
  
  it('shows nothing while loading', () => {
    const { container } = renderWithClient(<PlantsSummary />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing, and no error, when a request fails', async () => {
    server.use(http.get('/api/plants', () => HttpResponse.json({}, { status: 500 })));
    const { container, queryClient } = renderWithClient(<PlantsSummary />);

    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(container).toBeEmptyDOMElement();
  });
});