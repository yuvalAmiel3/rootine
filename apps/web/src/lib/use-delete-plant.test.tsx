// TODO(you): tests for useDeletePlant. Hints:
//  - Same setup as lib/plants.test.tsx: a QueryClientProvider wrapper and renderHook.
//  - The "refreshes" test needs a tiny fake server like the useCreatePlant test there: a
//    `plants` array that the DELETE handler removes from, and GET handlers that read it.
//    Render usePlants() and useRooms() in the same renderHook as useDeletePlant(), delete, then
//    waitFor the list to shrink and the room count to drop.
//  - To prove the detail query is not refetched: render usePlant('p-monty') too, count GET
//    /api/plants/p-monty requests in a handler, and check the count did not grow after the delete.
//  - A failed delete (500 or 404) must leave the caches alone: check no list was refetched.
import { describe, it } from 'vitest';

describe('useDeletePlant', () => {
  it.todo('sends DELETE for the given plant');
  it.todo('refreshes the plant list and the room counts after a delete');
  it.todo('does not refetch the deleted plant itself');
  it.todo('refreshes nothing when the request fails');
});
