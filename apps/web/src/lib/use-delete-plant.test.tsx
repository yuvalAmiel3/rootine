import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import { createQueryClient } from './query-client'
import { useDeletePlant, usePlant, usePlants, useRooms } from './plants'
import { kitchen, makePlant, makeRoom, samplePlants } from '@/test/fixtures'

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe('useDeletePlant', () => {
  it('sends DELETE for the given plant', async () => {
    let deletedUrl: string | undefined
    server.use(
      http.delete('/api/plants/:id', ({ request }) => {
        deletedUrl = request.url
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useDeletePlant(), { wrapper })

    await act(() => result.current.mutateAsync('p-monty'))

    expect(deletedUrl).toMatch(/\/api\/plants\/p-monty$/)
  })

  it('refreshes the plant list and the room counts after a delete', async () => {
    // A tiny fake server: deleting a plant removes its row and lowers the kitchen count.
    const doomed = samplePlants.find((p) => p.roomId === kitchen.id)!
    let plants = [...samplePlants]
    let kitchenCount = 2
    server.use(
      http.get('/api/plants', () => HttpResponse.json({ items: plants })),
      http.get('/api/rooms', () =>
        HttpResponse.json({ items: [makeRoom({ ...kitchen, plantCount: kitchenCount })] }),
      ),
      http.delete('/api/plants/:id', () => {
        plants = plants.filter((p) => p.id !== doomed.id)
        kitchenCount -= 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ plants: usePlants(), rooms: useRooms(), remove: useDeletePlant() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.plants.data).toHaveLength(6))

    await act(() => result.current.remove.mutateAsync(doomed.id))

    await waitFor(() => expect(result.current.plants.data).toHaveLength(5))
    await waitFor(() => expect(result.current.rooms.data?.[0].plantCount).toBe(1))
  })
    
  it('does not refetch the deleted plant itself', async () => {
    let detailRequests = 0
    server.use(
      http.get('/api/plants/:id', () => {
        detailRequests += 1
        return HttpResponse.json({ plant: makePlant({ id: 'p-monty' }) })
      }),
      http.delete('/api/plants/:id', () => new HttpResponse(null, { status: 204 })),
    )
    const { wrapper } = setup()
    // Two separate "screens" on the same cache: the plant's page, and the delete button.
    const page = renderHook(() => usePlant('p-monty'), { wrapper })
    const button = renderHook(() => useDeletePlant(), { wrapper })
    await waitFor(() => expect(page.result.current.isSuccess).toBe(true))

    await act(() => button.result.current.mutateAsync('p-monty'))

    expect(detailRequests).toBe(1)
  })

  it('refreshes nothing when the request fails', async () => {
    let listRequests = 0
    let roomRequests = 0
    server.use(
      http.get('/api/plants', () => {
        listRequests += 1
        return HttpResponse.json({ items: samplePlants })
      }),
      http.get('/api/rooms', () => {
        roomRequests += 1
        return HttpResponse.json({ items: [kitchen] })
      }),
      http.get('/api/plants/:id', () => HttpResponse.json({ plant: makePlant({ id: 'p-monty' }) })),
      http.delete('/api/plants/:id', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    )
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({
        plants: usePlants(),
        rooms: useRooms(),
        plant: usePlant('p-monty'),
        remove: useDeletePlant(),
      }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.plant.isSuccess).toBe(true))
    await waitFor(() => expect(result.current.plants.isSuccess).toBe(true))
    await waitFor(() => expect(result.current.rooms.isSuccess).toBe(true))

    await act(async () => {
      await expect(result.current.remove.mutateAsync('p-monty')).rejects.toThrow()
    })

    // The plant still exists, so nothing was refetched and its own page data is still cached.
    expect(listRequests).toBe(1)
    expect(roomRequests).toBe(1)
    expect(result.current.plant.data?.id).toBe('p-monty')
  })
})
