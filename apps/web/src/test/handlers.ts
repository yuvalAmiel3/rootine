import type { User } from '@rootine/shared'
import { http, HttpResponse } from 'msw'

export const testUser: User = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada',
  createdAt: '2026-01-01T00:00:00.000Z',
}

// Defaults: nobody is signed in; login, register and demo succeed. Tests override per case with
// server.use(...). Unhandled requests fail the test (see setup.ts).
export const handlers = [
  http.get('/api/auth/me', () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })),
  http.post('/api/auth/login', () => HttpResponse.json({ user: testUser })),
  http.post('/api/auth/register', () => HttpResponse.json({ user: testUser }, { status: 201 })),
  http.post('/api/auth/demo', () => HttpResponse.json({ user: testUser })),
  http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
]
