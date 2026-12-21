import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, type InitialEntry } from 'react-router';
import { createQueryClient } from '@/lib/query-client';

// Renders with a fresh QueryClient and a router that starts at `route`. Several routes are a
// visited history, ending on the last one (so "Back" has somewhere to go). Returns the client,
// so tests can read the cache.
export function renderWithClient(
  ui: ReactElement,
  { route = '/' }: { route?: InitialEntry | InitialEntry[] } = {},
) {
  const entries = [route].flat();
  const queryClient = createQueryClient();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  return { queryClient, ...view };
}
