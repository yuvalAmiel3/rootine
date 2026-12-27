import type { Plant, PlantCondition, Room } from '@rootine/shared'

// The health read every identification answer carries. Most tests are not about it.
export const healthyCondition: PlantCondition = { status: 'healthy', symptoms: [], note: null }
export const unclearCondition: PlantCondition = { status: 'unclear', symptoms: [], note: null }
export const symptomCondition: PlantCondition = { status: 'symptom', symptoms: ['yellowing_lower_leaves'], note: null }

const at = '2026-01-01T00:00:00.000Z'

export const makeRoom = (overrides: Partial<Room> = {}): Room => ({
  id: 'room-1',
  name: 'Living room',
  createdAt: at,
  plantCount: 0,
  ...overrides,
})

export const makePlant = (overrides: Partial<Plant> = {}): Plant => ({
  id: 'plant-1',
  roomId: null,
  nickname: 'Monty',
  speciesLabel: 'Monstera',
  photoUrl: null,
  createdAt: at,
  updatedAt: at,
  ...overrides,
})

// The same six plants and three rooms as the demo seed. Room ids are real uuids because the
// Home screen only trusts a ?room= value that looks like one.
export const livingRoom = makeRoom({ id: '11111111-1111-4111-8111-111111111111', name: 'Living room', plantCount: 2 })
export const bedroom = makeRoom({ id: '22222222-2222-4222-8222-222222222222', name: 'Bedroom', plantCount: 2 })
export const kitchen = makeRoom({ id: '33333333-3333-4333-8333-333333333333', name: 'Kitchen', plantCount: 2 })
export const sampleRooms: Room[] = [livingRoom, bedroom, kitchen]

export const samplePlants: Plant[] = [
  makePlant({ id: 'p-monty', nickname: 'Monty', speciesLabel: 'Monstera', roomId: livingRoom.id }),
  makePlant({ id: 'p-fig', nickname: 'Fig', speciesLabel: 'Fiddle-leaf fig', roomId: livingRoom.id }),
  makePlant({ id: 'p-sansa', nickname: 'Sansa', speciesLabel: 'Snake plant', roomId: bedroom.id }),
  makePlant({ id: 'p-pothos', nickname: 'Pothos', speciesLabel: 'Golden pothos', roomId: kitchen.id }),
  makePlant({ id: 'p-pepper', nickname: 'Pepper', speciesLabel: 'Peperomia', roomId: kitchen.id }),
  makePlant({ id: 'p-zed', nickname: 'Zed', speciesLabel: 'ZZ plant', roomId: bedroom.id }),
]
