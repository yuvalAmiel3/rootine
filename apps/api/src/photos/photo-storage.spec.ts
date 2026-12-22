import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { S3Client } from '@aws-sdk/client-s3';
import type { Env } from '../config/env';
import { createPhotoStorage } from './create-photo-storage';
import { LocalPhotoStorage } from './local-photo-storage';
import { MAX_UPLOAD_BYTES, pendingKey } from './photo-storage';
import { S3PhotoStorage } from './s3-photo-storage';

const env = (overrides: Partial<Env>) => ({ PHOTOS_DIR: '.photos', ...overrides }) as Env;

describe('S3PhotoStorage', () => {
  // Signing happens locally, so a real client with made-up credentials is enough to inspect the policy.
  const client = new S3Client({
    region: 'eu-central-1',
    credentials: { accessKeyId: 'AKIAEXAMPLE', secretAccessKey: 'secret' },
  });
  const storage = new S3PhotoStorage('rootine-photos-test', client);

  it('hands out a presigned POST to the bucket', async () => {
    const { url, fields } = await storage.createUpload('pending/u1/abc.jpg');

    expect(url).toContain('rootine-photos-test');
    expect(fields.key).toBe('pending/u1/abc.jpg');
    expect(fields['Content-Type']).toBe('image/jpeg');
  });

  it('signs a policy that fixes the key, the type and the size range, and expires', async () => {
    const { fields } = await storage.createUpload('pending/u1/abc.jpg');
    const policy = JSON.parse(Buffer.from(fields.Policy!, 'base64').toString('utf8')) as {
      expiration: string;
      conditions: unknown[];
    };

    expect(policy.conditions).toContainEqual({ key: 'pending/u1/abc.jpg' });
    expect(policy.conditions).toContainEqual({ 'Content-Type': 'image/jpeg' });
    expect(policy.conditions).toContainEqual(['content-length-range', 1, MAX_UPLOAD_BYTES]);
    expect(policy.conditions).toContainEqual({ bucket: 'rootine-photos-test' });
    const ttlMs = new Date(policy.expiration).getTime() - Date.now();
    expect(ttlMs).toBeGreaterThan(0);
    expect(ttlMs).toBeLessThanOrEqual(5 * 60_000);
  });
});

describe('LocalPhotoStorage', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'rootine-photos-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('points the upload at the dev route and carries the key', async () => {
    const upload = await new LocalPhotoStorage(dir).createUpload('pending/u1/abc.jpg');
    expect(upload).toEqual({ url: '/api/dev-photos', fields: { key: 'pending/u1/abc.jpg' } });
  });

  it('saves the bytes under the key', async () => {
    await new LocalPhotoStorage(dir).save('pending/u1/abc.jpg', Buffer.from('jpeg-bytes'));
    expect((await readFile(path.join(dir, 'pending/u1/abc.jpg'))).toString()).toBe('jpeg-bytes');
  });

  it('refuses a key that leaves the folder', async () => {
    await expect(new LocalPhotoStorage(dir).save('../escape.jpg', Buffer.from('x'))).rejects.toThrow('Invalid photo key');
  });
});

describe('createPhotoStorage', () => {
  it('uses S3 when a bucket is set, even in production', () => {
    expect(createPhotoStorage(env({ PHOTOS_BUCKET: 'b', NODE_ENV: 'production' }))?.kind).toBe('s3');
  });
  it('uses a local folder in development and tests', () => {
    expect(createPhotoStorage(env({ NODE_ENV: 'test' }))?.kind).toBe('local');
    expect(createPhotoStorage(env({}))?.kind).toBe('local');
  });
  it('has no storage in production without a bucket', () => {
    expect(createPhotoStorage(env({ NODE_ENV: 'production' }))).toBeNull();
  });
});

describe('pendingKey', () => {
  it('puts the owner in the path', () => {
    expect(pendingKey('u1', 'abc')).toBe('pending/u1/abc.jpg');
  });
});
