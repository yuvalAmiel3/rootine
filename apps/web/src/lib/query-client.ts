import { QueryClient } from '@tanstack/react-query'

// In-memory only: nothing is persisted to localStorage. No automatic retries: a failed request
// shows an error with a Retry button instead of hanging on hidden retries.
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000 },
      mutations: { retry: false },
    },
  })
}
