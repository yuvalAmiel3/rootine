export const PHOTO_STORAGE = Symbol('PHOTO_STORAGE');

/** Photos are shrunk to a JPEG of a few hundred KB in the browser; this is the ceiling. */
export const MAX_UPLOAD_BYTES = 1024 * 1024;
/** How long an upload permission stays valid. */
export const UPLOAD_TTL_SECONDS = 5 * 60;

/** Where to send one photo: a multipart POST with `fields` first, then the file as "file". */
export interface PresignedUpload {
  url: string;
  fields: Record<string, string>;
}

/**
 * Where photo bytes live. S3 in production; a folder on disk for local development, so nothing
 * but Node is needed. `null` (no storage configured) makes the upload endpoint answer 503.
 */
export interface PhotoStorage {
  readonly kind: 's3' | 'local';
  /** Permission for the browser to store one JPEG (up to MAX_UPLOAD_BYTES) at `key`. */
  createUpload(key: string): Promise<PresignedUpload>;
}

/** Uploads land here first; a lifecycle rule deletes them after a day unless they are attached. */
export const pendingKey = (userId: string, uploadId: string) => `pending/${userId}/${uploadId}.jpg`;
