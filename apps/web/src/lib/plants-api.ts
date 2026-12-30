import {
  plantHistoryResponseSchema,
  plantListResponseSchema,
  plantPhotoResponseSchema,
  plantResponseSchema,
  roomListResponseSchema,
  roomResponseSchema,
  type AddPlantPhotoInput,
  type CreatePlantInput,
  type CreateRoomInput,
  type Plant,
  type PlantHistoryResponse,
  type PlantPhoto,
  type Room,
  type UpdatePlantInput,
} from '@rootine/shared'
import type { ZodType } from 'zod'
import { request } from './api'

export interface PlantFilters {
  roomId?: string
  q?: string
}

// Parsing every answer with the shared schema means a contract change fails loudly here,
// not as "undefined is not a function" somewhere in a component.
async function readJson<T>(res: Response, schema: ZodType<T>): Promise<T> {
  return schema.parse(await res.json())
}

function sendJson(method: 'POST' | 'PATCH', body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) }
}

export async function getPlants(filters: PlantFilters = {}): Promise<Plant[]> {
  const params = new URLSearchParams()
  // Empty values are left out: no filter, not "match nothing".
  if (filters.roomId) params.set('roomId', filters.roomId)
  if (filters.q) params.set('q', filters.q)
  const query = params.size > 0 ? `?${params}` : ''

  const { items } = await readJson(await request(`/api/plants${query}`), plantListResponseSchema)
  return items
}

export async function getPlant(id: string): Promise<Plant> {
  const { plant } = await readJson(await request(`/api/plants/${id}`), plantResponseSchema)
  return plant
}

export async function createPlant(input: CreatePlantInput): Promise<Plant> {
  const res = await request('/api/plants', sendJson('POST', input))
  return (await readJson(res, plantResponseSchema)).plant
}

export async function updatePlant(id: string, input: UpdatePlantInput): Promise<Plant> {
  const res = await request(`/api/plants/${id}`, sendJson('PATCH', input))
  return (await readJson(res, plantResponseSchema)).plant
}

export async function deletePlant(id: string): Promise<void> {
  await request(`/api/plants/${id}`, { method: 'DELETE' })
}

export async function getRooms(): Promise<Room[]> {
  const { items } = await readJson(await request('/api/rooms'), roomListResponseSchema)
  return items
}

export async function createRoom(input: CreateRoomInput): Promise<Room> {
  const res = await request('/api/rooms', sendJson('POST', input))
  return (await readJson(res, roomResponseSchema)).room
}

// A plant's timeline and what the rules make of it (status, recovery, comparison). See GET /api/plants/:id/history.
export async function getPlantHistory(id: string): Promise<PlantHistoryResponse> {
  return readJson(await request(`/api/plants/${id}/history`), plantHistoryResponseSchema)
}

// Adds an uploaded photo (see uploadPhoto) to a plant. `analysis` links the scan of this photo to it.
export async function addPlantPhoto(plantId: string, input: AddPlantPhotoInput): Promise<PlantPhoto> {
  const res = await request(`/api/plants/${plantId}/photos`, sendJson('POST', input))
  return (await readJson(res, plantPhotoResponseSchema)).photo
}
