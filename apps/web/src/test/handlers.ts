import type { User } from '@rootine/shared'
import { http, HttpResponse } from 'msw'
import { sampleRooms, samplePlants } from './fixtures'

export const testUser: User = {
  id: 'user-1',
  email: 'ada@example.com',
  displayName: 'Ada',
  createdAt: '2026-01-01T00:00:00.000Z',
}

// Defaults: nobody is signed in; login, register and demo succeed; plants and rooms are the six
// demo plants and three rooms (reads only; there are no default writes). Tests override per case
// with server.use(...). Unhandled requests fail the test (see setup.ts).
export const handlers = [
  http.get('/api/auth/me', () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })),
  http.post('/api/auth/login', () => HttpResponse.json({ user: testUser })),
  http.post('/api/auth/register', () => HttpResponse.json({ user: testUser }, { status: 201 })),
  http.post('/api/auth/demo', () => HttpResponse.json({ user: testUser })),
  http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })),

  // Same filtering rules as the real API: own roomId, case-insensitive match on nickname/species.
  http.get('/api/plants', ({ request }) => {
    const params = new URL(request.url).searchParams
    const roomId = params.get('roomId')
    const q = params.get('q')?.toLowerCase()
    const items = samplePlants.filter(
      (p) =>
        (!roomId || p.roomId === roomId) &&
        (!q || `${p.nickname ?? ""} ${p.speciesLabel}`.toLowerCase().includes(q)),
    )
    return HttpResponse.json({ items })
  }),
  // A plant with no photos yet: the timeline is empty and there is nothing to say about its condition.
  http.get('/api/plants/:id/history', () =>
    HttpResponse.json({ items: [], status: 'first_photo', recovery: null, compare: null }),
  ),
  http.get('/api/plants/:id', ({ params }) => {
    const plant = samplePlants.find((p) => p.id === params.id)
    return plant
      ? HttpResponse.json({ plant })
      : HttpResponse.json({ message: 'Plant not found' }, { status: 404 })
  }),
  http.get('/api/rooms', () => HttpResponse.json({ items: sampleRooms })),
]
