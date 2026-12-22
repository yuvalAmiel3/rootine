import { mkdir, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import type { PhotoStorage, PresignedUpload } from './photo-storage';

/**
 * Development storage: files in a folder, uploaded through the API's own /api/dev-photos route
 * (see DevPhotosController), which only exists when this driver is in use.
 */
export class LocalPhotoStorage implements PhotoStorage {
  readonly kind = 'local';
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  createUpload(key: string): Promise<PresignedUpload> {
    return Promise.resolve({ url: '/api/dev-photos', fields: { key } });
  }

  async save(key: string, data: Buffer): Promise<void> {
    const target = path.resolve(this.root, key);
    // Defence in depth: the controller only passes keys it built, but never write outside the folder.
    if (!target.startsWith(this.root + path.sep)) throw new Error('Invalid photo key');
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }
}
