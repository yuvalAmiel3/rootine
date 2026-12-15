import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { UpdatePlantInput } from '@rootine/shared'
import * as api from './plants-api'

// One root key per resource, so invalidating ['plants'] refreshes the list and every detail.
export const plantsKey = ['plants'] as const
export const roomsKey = ['rooms'] as const

export const plantListKey = (filters: api.PlantFilters) => [...plantsKey, 'list', filters] as const
export const plantKey = (id: string) => [...plantsKey, 'detail', id] as const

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

// useDeletePlant is intentionally missing: it is written by hand in step 5.
