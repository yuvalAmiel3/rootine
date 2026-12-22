import { copyFile, mkdir, open, rm, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import type { PhotoStorage, PresignedUpload, StoredObjectInfo } from './photo-storage';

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

  /** The file for `key`. Never outside the folder, whatever the key says. */
  pathFor(key: string): string {
    const target = path.resolve(this.root, key);
    if (!target.startsWith(this.root + path.sep)) throw new Error('Invalid photo key');
    return target;
  }

  async save(key: string, data: Buffer): Promise<void> {
    const target = this.pathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async inspect(key: string): Promise<StoredObjectInfo | null> {
    let file;
    try {
      file = await open(this.pathFor(key), 'r');
    } catch {
      return null;
    }
    try {
      const { size } = await file.stat();
      const buffer = Buffer.alloc(12);
      const { bytesRead } = await file.read(buffer, 0, 12, 0);
      return { size, firstBytes: buffer.subarray(0, bytesRead) };
    } finally {
      await file.close();
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    const target = this.pathFor(toKey);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(this.pathFor(fromKey), target);
  }

  async remove(keys: string[]): Promise<void> {
    await Promise.all(keys.map((key) => rm(this.pathFor(key), { force: true })));
  }

  /** Served by DevPhotosController, which only exists with this driver. */
  urlFor(key: string): string {
    return `/api/dev-photos/${key}`;
  }
}
