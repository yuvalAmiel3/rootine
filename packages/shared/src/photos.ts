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
