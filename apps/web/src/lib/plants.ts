import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { UpdatePlantInput } from '@rootine/shared'
import * as api from './plants-api'

// One root key per resource, so invalidating ['plants'] refreshes the list and every detail.
export const plantsKey = ['plants'] as const
export const roomsKey = ['rooms'] as const

export const plantListKey = (filters: api.PlantFilters) => [...plantsKey, 'list', filters] as const
export const plantKey = (id: string) => [...plantsKey, 'detail', id] as const
export const plantHistoryKey = (id: string) => [...plantsKey, 'history', id] as const

// The plants matching the filters. While new filters load, the old list stays on screen
// instead of flashing empty (typing in the search box would otherwise flicker).
export function usePlants(filters: api.PlantFilters = {}) {
  return useQuery({
    queryKey: plantListKey(filters),
    queryFn: () => api.getPlants(filters),
    placeholderData: keepPreviousData,
  })
}

export function usePlant(id: string) {
  return useQuery({ queryKey: plantKey(id), queryFn: () => api.getPlant(id) })
}

// The plant's timeline and status. Under the ['plants'] root, so anything that refreshes plants refreshes this too.
export function usePlantHistory(id: string) {
  return useQuery({ queryKey: plantHistoryKey(id), queryFn: () => api.getPlantHistory(id) })
}

export function useRooms() {
  return useQuery({ queryKey: roomsKey, queryFn: api.getRooms })
}

// Plants and room counts change together: adding, moving or removing a plant changes
// the plantCount of its room(s), so both caches are refreshed.
function refreshPlantsAndRooms(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: plantsKey }),
    queryClient.invalidateQueries({ queryKey: roomsKey }),
  ])
}

export function useCreatePlant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.createPlant,
    onSuccess: () => refreshPlantsAndRooms(queryClient),
  })
}

export function useUpdatePlant(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdatePlantInput) => api.updatePlant(id, input),
    onSuccess: () => refreshPlantsAndRooms(queryClient),
  })
}

// A new room has no plants, so only the rooms list changes.
export function useCreateRoom() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.createRoom,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: roomsKey }),
  })
}

// TODO(you): finish useDeletePlant. As it stands the plant IS deleted on the server, but nothing
// on screen learns about it: Home would keep showing the deleted plant and its room's old count
// for up to staleTime (30 s), because the cached lists are never refreshed.
//
// Hints:
//  - Look at useCreatePlant and useUpdatePlant above: what do they do in onSuccess?
//  - After a delete, which cached data is wrong? The plant lists, and the room counts (the
//    plant's room now has one plant fewer). Which keys are those?
//  - Careful: ['plants'] is also the prefix of this plant's own detail query
//    (plantKey(id)). The detail page is still mounted when onSuccess runs, so invalidating it
//    would refetch a plant that no longer exists and flash a 404 before the page navigates away.
//    Look at queryClient.removeQueries({ queryKey }) and think about what to invalidate instead.
//  - mutationFn receives the id you pass to mutate(id).
export function useDeletePlant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deletePlant(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: plantKey(id) })
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: [...plantsKey, 'list'] }),
        queryClient.invalidateQueries({ queryKey: roomsKey }),
      ])
    },
  })
}
