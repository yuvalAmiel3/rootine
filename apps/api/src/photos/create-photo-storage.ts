import type { Env } from '../config/env';
import { LocalPhotoStorage } from './local-photo-storage';
import type { PhotoStorage } from './photo-storage';
import { S3PhotoStorage } from './s3-photo-storage';

/** S3 when a bucket is configured, a local folder outside production, otherwise none (503). */
export function createPhotoStorage(env: Env): PhotoStorage | null {
  if (env.PHOTOS_BUCKET) return new S3PhotoStorage(env.PHOTOS_BUCKET, env.PHOTOS_BASE_URL);
  if (env.NODE_ENV !== 'production') return new LocalPhotoStorage(env.PHOTOS_DIR);
  return null;
}
