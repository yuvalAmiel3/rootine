import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { kitchen, livingRoom, makePlant, makeRoom, samplePlants, sampleRooms } from '@/test/fixtures'
import { server } from '@/test/server'
import {
  createPlant,
  createRoom,
  deletePlant,
  getPlant,
  getPlants,
  getRooms,
  updatePlant,
} from './plants-api'

describe('getPlants', () => {
  it('returns the plants from the { items } envelope', async () => {
    await expect(getPlants()).resolves.toEqual(samplePlants)
  })

  it('sends roomId and q as query parameters', async () => {
    let url = ''
    server.use(
      http.get('/api/plants', ({ request }) => {
        url = request.url
        return HttpResponse.json({ items: [] })
      }),
    )

    await getPlants({ roomId: kitchen.id, q: 'pot' })

    const params = new URL(url).searchParams
    expect(params.get('roomId')).toBe(kitchen.id)
    expect(params.get('q')).toBe('pot')
  })

  it('leaves empty filters out of the address', async () => {
    let url = ''
    server.use(
      http.get('/api/plants', ({ request }) => {
        url = request.url
        return HttpResponse.json({ items: [] })
      }),
    )

    await getPlants({ roomId: '', q: '' })

    expect(new URL(url).search).toBe('')
  })

  it('fails loudly when the answer does not match the contract', async () => {
    server.use(
      http.get('/api/plants', () => HttpResponse.json({ items: [{ id: 'x', nickname: 'No species' }] })),
    )

    await expect(getPlants()).rejects.toThrow()
  })

  it('throws ApiError for a server error', async () => {
    server.use(http.get('/api/plants', () => HttpResponse.json({ message: 'Boom' }, { status: 500 })))

    await expect(getPlants()).rejects.toMatchObject({ name: 'ApiError', status: 500, message: 'Boom' })
  })
})

describe('getPlant', () => {
  it('returns one plant', async () => {
    await expect(getPlant('p-monty')).resolves.toEqual(samplePlants[0])
  })

  it('throws ApiError 404 for an unknown or foreign plant', async () => {
    await expect(getPlant('nope')).rejects.toMatchObject({ name: 'ApiError', status: 404 })
  })
})

describe('createPlant', () => {
  it('posts the input as JSON and returns the new plant', async () => {
    let body: unknown
    const created = makePlant({ id: 'new', nickname: 'Rex', speciesLabel: 'Cactus', roomId: livingRoom.id })
    server.use(
      http.post('/api/plants', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ plant: created }, { status: 201 })
      }),
    )

    const plant = await createPlant({ nickname: 'Rex', speciesLabel: 'Cactus', roomId: livingRoom.id })

    expect(body).toEqual({ nickname: 'Rex', speciesLabel: 'Cactus', roomId: livingRoom.id })
    expect(plant).toEqual(created)
  })
})

describe('updatePlant', () => {
  it('patches only the fields it is given', async () => {
    let method = ''
    let body: unknown
    server.use(
      http.patch('/api/plants/:id', async ({ request, params }) => {
        method = request.method
        body = await request.json()
        return HttpResponse.json({ plant: makePlant({ id: String(params.id), nickname: 'Big Monty' }) })
      }),
    )

    const plant = await updatePlant('p-monty', { nickname: 'Big Monty' })

    expect(method).toBe('PATCH')
    expect(body).toEqual({ nickname: 'Big Monty' })
    expect(plant.nickname).toBe('Big Monty')
  })

  it('sends roomId: null, which means "take it out of its room"', async () => {
    let raw = ''
    server.use(
      http.patch('/api/plants/:id', async ({ request }) => {
        raw = await request.text()
        return HttpResponse.json({ plant: makePlant() })
      }),
    )

    await updatePlant('p-monty', { roomId: null })

    expect(JSON.parse(raw)).toEqual({ roomId: null })
  })
})

describe('deletePlant', () => {
  it('resolves with nothing on 204', async () => {
    server.use(http.delete('/api/plants/:id', () => new HttpResponse(null, { status: 204 })))

    await expect(deletePlant('p-monty')).resolves.toBeUndefined()
  })

  it('throws ApiError 404 when the plant is not yours', async () => {
    server.use(
      http.delete('/api/plants/:id', () => HttpResponse.json({ message: 'Plant not found' }, { status: 404 })),
    )

    await expect(deletePlant('x')).rejects.toMatchObject({ status: 404, message: 'Plant not found' })
  })
})

describe('rooms', () => {
  it('getRooms returns the rooms with their plantCount', async () => {
    const rooms = await getRooms()

    expect(rooms).toEqual(sampleRooms)
    expect(rooms[0].plantCount).toBe(2)
  })

  it('createRoom posts the name and returns the room', async () => {
    let body: unknown
    server.use(
      http.post('/api/rooms', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ room: makeRoom({ name: 'Balcony' }) }, { status: 201 })
      }),
    )

    const room = await createRoom({ name: 'Balcony' })

    expect(body).toEqual({ name: 'Balcony' })
    expect(room.name).toBe('Balcony')
  })

  it('createRoom surfaces the 409 message for a duplicate name', async () => {
    server.use(
      http.post('/api/rooms', () =>
        HttpResponse.json({ message: 'You already have a room with that name' }, { status: 409 }),
      ),
    )

    await expect(createRoom({ name: 'Kitchen' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'You already have a room with that name',
    })
  })
})
