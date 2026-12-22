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
  /** The first bytes and the size of the object at `key`, or null if there is none. */
  inspect(key: string): Promise<StoredObjectInfo | null>;
  copy(fromKey: string, toKey: string): Promise<void>;
  /** Deletes the objects; keys that do not exist are not an error. */
  remove(keys: string[]): Promise<void>;
  /** The address the web app uses to show the photo stored at `key`. */
  urlFor(key: string): string;
}

export interface StoredObjectInfo {
  size: number;
  /** Enough bytes to recognise the file type (the first 12). */
  firstBytes: Buffer;
}

/** Where a photo lives for good once it is attached to a plant. Served publicly by CloudFront under /photos/*. */
export const photoKey = (userId: string, uploadId: string) => `photos/${userId}/${uploadId}.jpg`;

/** Uploads land here first; a lifecycle rule deletes them after a day unless they are attached. */
export const pendingKey = (userId: string, uploadId: string) => `pending/${userId}/${uploadId}.jpg`;
