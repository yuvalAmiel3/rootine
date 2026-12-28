import { z } from 'zod';

const name = (max: number, label: string) =>
  z.string().trim().min(1, `Enter a ${label}`).max(max, `Use at most ${max} characters`);

const roomName = name(40, 'room name');

// ---- Rooms ----

export const roomSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.iso.datetime(),
  plantCount: z.int().nonnegative(),
});
export type Room = z.infer<typeof roomSchema>;

export const createRoomSchema = z.object({ name: roomName });
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const roomResponseSchema = z.object({ room: roomSchema });
export type RoomResponse = z.infer<typeof roomResponseSchema>;

// An envelope (not a bare array) so fields like nextCursor can be added without a breaking change.
export const roomListResponseSchema = z.object({ items: z.array(roomSchema) });
export type RoomListResponse = z.infer<typeof roomListResponseSchema>;

// ---- Plants ----

// photoUrl is the newest photo's address (or a stock image for demo plants). It is never accepted as
// input: photos come in through uploads.
export const plantSchema = z.object({
  id: z.string(),
  roomId: z.string().nullable(),
  // Null when the user gave none. Show it with plantDisplayName, which falls back to the species.
  nickname: z.string().nullable(),
  speciesLabel: z.string(),
  photoUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Plant = z.infer<typeof plantSchema>;

// Optional. Blank or whitespace-only means "no nickname" and becomes null, so nothing is stored for
// it and it is never copied from the species. Omitted means "not given" (create) or "unchanged"
// (PATCH); null (or a blank string) on PATCH clears it.
const nickname = z
  .string()
  .trim()
  .max(60, 'Use at most 60 characters')
  .nullable()
  .transform((value) => value || null);

const plantFields = z.object({
  nickname: nickname.optional(),
  speciesLabel: name(60, 'species'),
  // Must be one of the caller's own rooms; the API answers 404 for anyone else's.
  roomId: z.uuid().nullable().optional(),
});

// The analysis saved when the plant was scanned (the `analysisId` of POST /api/plants/identify) and the
// candidate (0-2) the user confirmed, or null when they typed the species by hand. Nothing else about
// the analysis is accepted: the candidates, model and prompt come from what the server saved.
export const plantAnalysisInputSchema = z.object({
  id: z.uuid(),
  chosenIndex: z.int().min(0).max(2).nullable().default(null),
});
export type PlantAnalysisInput = z.infer<typeof plantAnalysisInputSchema>;

export const createPlantSchema = plantFields.extend({
  // Linked to the plant's first photo after the plant is saved. It never makes adding the plant fail:
  // an unknown, someone else's or already used analysis is ignored. It needs `photoUpload` to link to.
  analysis: plantAnalysisInputSchema.optional(),
  // The id from POST /api/photo-uploads, once the photo has been sent to storage. It becomes the
  // plant's first photo. Photos are not accepted as a URL: only uploads the API issued to this user.
  photoUpload: z.uuid().optional(),
});
export type CreatePlantInput = z.infer<typeof createPlantSchema>;

// PATCH: every field optional. `roomId: null` takes the plant out of its room, `nickname: null`
// removes the nickname.
export const updatePlantSchema = plantFields
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Send at least one field to change' });
export type UpdatePlantInput = z.infer<typeof updatePlantSchema>;

// Route params and query strings arrive as strings, so these are validated like request bodies.
export const idParamSchema = z.object({ id: z.uuid() });
export type IdParam = z.infer<typeof idParamSchema>;

export const listPlantsQuerySchema = z.object({
  roomId: z.uuid().optional(),
  // An empty ?q= means "no search", not "match nothing".
  q: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export type ListPlantsQuery = z.infer<typeof listPlantsQuerySchema>;

export const plantResponseSchema = z.object({ plant: plantSchema });
export type PlantResponse = z.infer<typeof plantResponseSchema>;

export const plantListResponseSchema = z.object({ items: z.array(plantSchema) });
export type PlantListResponse = z.infer<typeof plantListResponseSchema>;
