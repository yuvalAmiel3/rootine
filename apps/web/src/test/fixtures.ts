import type { Plant, Room } from '@rootine/shared'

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

// The same six plants and three rooms as the demo seed.
export const livingRoom = makeRoom({ id: 'room-living', name: 'Living room', plantCount: 2 })
export const bedroom = makeRoom({ id: 'room-bed', name: 'Bedroom', plantCount: 2 })
export const kitchen = makeRoom({ id: 'room-kitchen', name: 'Kitchen', plantCount: 2 })
export const sampleRooms: Room[] = [livingRoom, bedroom, kitchen]

export const samplePlants: Plant[] = [
  makePlant({ id: 'p-monty', nickname: 'Monty', speciesLabel: 'Monstera', roomId: livingRoom.id }),
  makePlant({ id: 'p-fig', nickname: 'Fig', speciesLabel: 'Fiddle-leaf fig', roomId: livingRoom.id }),
  makePlant({ id: 'p-sansa', nickname: 'Sansa', speciesLabel: 'Snake plant', roomId: bedroom.id }),
  makePlant({ id: 'p-pothos', nickname: 'Pothos', speciesLabel: 'Golden pothos', roomId: kitchen.id }),
  makePlant({ id: 'p-pepper', nickname: 'Pepper', speciesLabel: 'Peperomia', roomId: kitchen.id }),
  makePlant({ id: 'p-zed', nickname: 'Zed', speciesLabel: 'ZZ plant', roomId: bedroom.id }),
]
