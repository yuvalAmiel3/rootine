import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server'

// A request without a matching handler fails loudly instead of reaching the network.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

afterEach(() => {
  // Without vitest globals, Testing Library cannot unmount rendered components by itself.
  cleanup()
  server.resetHandlers()
})

afterAll(() => server.close())
