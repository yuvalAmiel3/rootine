// TODO(you): tests for PlantsSummary. Hints:
//  - renderWithClient(<PlantsSummary />) from '@/test/render'. The default MSW handlers serve
//    the six demo plants and three rooms, so the default case needs no server.use.
//  - For other data override per test: server.use(http.get('/api/plants', ...)), with makePlant()
//    and makeRoom() from '@/test/fixtures'.
//  - Use findByText to wait for the data; queryByText + not.toBeInTheDocument() for "nothing shown".
//  - The singular case needs exactly one plant and one room.
import { describe, it } from 'vitest';

describe('PlantsSummary', () => {
  it.todo('shows the number of plants and rooms');
  it.todo('uses the singular for one plant and one room');
  it.todo('counts a plant that has no room');
  it.todo('shows nothing while loading');
  it.todo('shows nothing, and no error, when a request fails');
});
