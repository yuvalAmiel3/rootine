import { z } from 'zod';

// Answer to POST /api/photo-uploads: where to send one photo. Send a multipart/form-data POST to
// `url` with every entry of `fields` first (in order), then the file in a field named "file".
// Then pass `uploadId` to the API call that attaches the photo to a plant.
export const photoUploadResponseSchema = z.object({
  uploadId: z.uuid(),
  url: z.string(),
  fields: z.record(z.string(), z.string()),
});
export type PhotoUploadResponse = z.infer<typeof photoUploadResponseSchema>;

// ---- A plant's photos ----

// Where a photo came from: the identification flow, or the plant diary (later).
export const photoSourceSchema = z.enum(['identify', 'diary']);
export type PhotoSource = z.infer<typeof photoSourceSchema>;

export const plantPhotoSchema = z.object({
  id: z.string(),
  plantId: z.string(),
  // Where to show it from. The API builds it from the stored key, so it may change (new domain).
  url: z.string(),
  source: photoSourceSchema,
  takenAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type PlantPhoto = z.infer<typeof plantPhotoSchema>;

// POST /api/plants/:id/photos: attach an upload from POST /api/photo-uploads to this plant.
// The scan of this photo (the `analysisId` of POST /api/plants/identify), linked to it after it is saved. Only
// the id is accepted, and it never changes the plant's species; it is ignored when it is not the caller's, is
// already used, or found no plant, and never makes adding the photo fail.
export const photoAnalysisInputSchema = z.object({ id: z.uuid() });

export const addPlantPhotoSchema = z.object({
  uploadId: z.uuid(),
  source: photoSourceSchema.default('identify'),
  analysis: photoAnalysisInputSchema.optional(),
});
export type AddPlantPhotoInput = z.input<typeof addPlantPhotoSchema>;

export const photoParamSchema = z.object({ id: z.uuid(), photoId: z.uuid() });
export type PhotoParam = z.infer<typeof photoParamSchema>;

export const plantPhotoResponseSchema = z.object({ photo: plantPhotoSchema });
export type PlantPhotoResponse = z.infer<typeof plantPhotoResponseSchema>;

// Newest first.
export const plantPhotoListResponseSchema = z.object({ items: z.array(plantPhotoSchema) });
export type PlantPhotoListResponse = z.infer<typeof plantPhotoListResponseSchema>;
