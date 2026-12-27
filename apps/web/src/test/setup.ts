import './animation-event'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { server } from './server'

// A request without a matching handler fails loudly instead of reaching the network.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

// Tests start as a later load in a browser session, so the loading screen does not hold the app
// back for a full animation cycle (jsdom runs no animations). The splash tests set this themselves.
beforeEach(() => {
  sessionStorage.setItem('rootine-splash-seen', '1')
  // jsdom does not implement scrolling (it only logs an error); the scroll tests look at these calls.
  window.scrollTo = vi.fn()
})

afterEach(() => {
  // Without vitest globals, Testing Library cannot unmount rendered components by itself.
  cleanup()
  server.resetHandlers()
  sessionStorage.clear()
})

afterAll(() => server.close())
