import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { kitchen, makePlant, makeRoom, samplePlants, sampleRooms } from '@/test/fixtures'
import { server } from '@/test/server'
import { ApiError } from './api'
import { createQueryClient } from './query-client'
import { useCreatePlant, useCreateRoom, usePlant, usePlants, useRooms, useUpdatePlant } from './plants'

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe('usePlants', () => {
  it('loads the plants matching the filters', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => usePlants({ roomId: kitchen.id }), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((p) => p.nickname)).toEqual(['Pothos', 'Pepper'])
  })

  it('keeps showing the previous list while new filters load', async () => {
    server.use(
      http.get('/api/plants', async ({ request }) => {
        const q = new URL(request.url).searchParams.get('q')
        if (q) await delay(50)
        return HttpResponse.json({ items: q ? [samplePlants[1]] : samplePlants })
      }),
    )
    const { wrapper } = setup()
    const { result, rerender } = renderHook(({ q }) => usePlants({ q }), {
      wrapper,
      initialProps: { q: '' },
    })
    await waitFor(() => expect(result.current.data).toHaveLength(6))

    rerender({ q: 'fig' })

    expect(result.current.isPlaceholderData).toBe(true)
    expect(result.current.data).toHaveLength(6)
    await waitFor(() => expect(result.current.data).toHaveLength(1))
    expect(result.current.isPlaceholderData).toBe(false)
  })
})

describe('usePlant', () => {
  it('loads one plant', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => usePlant('p-monty'), { wrapper })

    await waitFor(() => expect(result.current.data?.nickname).toBe('Monty'))
  })

  it('reports a 404 as an error, so the screen can say "not found"', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => usePlant('nope'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect((result.current.error as ApiError).status).toBe(404)
  })
})

describe('useRooms', () => {
  it('loads the rooms with their plant counts', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useRooms(), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual(sampleRooms))
  })
})

describe('useCreatePlant', () => {
  it('refreshes the plant list and the room counts after a plant is added', async () => {
    // A tiny fake server: adding a plant adds a row and bumps the kitchen count.
    let plants = [...samplePlants]
    let kitchenCount = 2
    server.use(
      http.get('/api/plants', () => HttpResponse.json({ items: plants })),
      http.get('/api/rooms', () =>
        HttpResponse.json({ items: [makeRoom({ ...kitchen, plantCount: kitchenCount })] }),
      ),
      http.post('/api/plants', () => {
        const plant = makePlant({ id: 'new', nickname: 'Rex', roomId: kitchen.id })
        plants = [...plants, plant]
        kitchenCount += 1
        return HttpResponse.json({ plant }, { status: 201 })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ plants: usePlants(), rooms: useRooms(), create: useCreatePlant() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.rooms.data?.[0].plantCount).toBe(2))

    await act(() =>
      result.current.create.mutateAsync({ nickname: 'Rex', speciesLabel: 'Cactus', roomId: kitchen.id }),
    )

    await waitFor(() => expect(result.current.plants.data).toHaveLength(7))
    await waitFor(() => expect(result.current.rooms.data?.[0].plantCount).toBe(3))
  })

  it('does not refresh anything when the request fails', async () => {
    let roomRequests = 0
    server.use(
      http.get('/api/rooms', () => {
        roomRequests += 1
        return HttpResponse.json({ items: sampleRooms })
      }),
      http.post('/api/plants', () => HttpResponse.json({ message: 'Room not found' }, { status: 404 })),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ rooms: useRooms(), create: useCreatePlant() }), { wrapper })
    await waitFor(() => expect(result.current.rooms.isSuccess).toBe(true))

    await act(async () => {
      await result.current.create.mutateAsync({ nickname: 'Rex', speciesLabel: 'Cactus' }).catch(() => {})
    })

    expect(result.current.create.error).toMatchObject({ status: 404, message: 'Room not found' })
    expect(roomRequests).toBe(1)
  })
})

describe('useUpdatePlant', () => {
  it('patches that plant and refreshes the plant and the room counts', async () => {
    let patched: { url: string; body: unknown } | undefined
    let roomRequests = 0
    server.use(
      http.get('/api/rooms', () => {
        roomRequests += 1
        return HttpResponse.json({ items: sampleRooms })
      }),
      http.patch('/api/plants/:id', async ({ request }) => {
        patched = { url: request.url, body: await request.json() }
        return HttpResponse.json({ plant: makePlant({ id: 'p-monty', nickname: 'Big Monty' }) })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ plant: usePlant('p-monty'), rooms: useRooms(), update: useUpdatePlant('p-monty') }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.rooms.isSuccess).toBe(true))

    await act(() => result.current.update.mutateAsync({ nickname: 'Big Monty' }))

    expect(patched?.url).toMatch(/\/api\/plants\/p-monty$/)
    expect(patched?.body).toEqual({ nickname: 'Big Monty' })
    await waitFor(() => expect(roomRequests).toBe(2))
  })
})

describe('useCreateRoom', () => {
  it('refreshes the rooms, but not the plants', async () => {
    let plantRequests = 0
    let rooms = [...sampleRooms]
    server.use(
      http.get('/api/plants', () => {
        plantRequests += 1
        return HttpResponse.json({ items: samplePlants })
      }),
      http.get('/api/rooms', () => HttpResponse.json({ items: rooms })),
      http.post('/api/rooms', () => {
        const room = makeRoom({ id: 'room-new', name: 'Balcony' })
        rooms = [...rooms, room]
        return HttpResponse.json({ room }, { status: 201 })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ plants: usePlants(), rooms: useRooms(), create: useCreateRoom() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.rooms.data).toHaveLength(3))
    await waitFor(() => expect(result.current.plants.isSuccess).toBe(true))

    await act(() => result.current.create.mutateAsync({ name: 'Balcony' }))

    await waitFor(() => expect(result.current.rooms.data).toHaveLength(4))
    expect(plantRequests).toBe(1)
  })
})
