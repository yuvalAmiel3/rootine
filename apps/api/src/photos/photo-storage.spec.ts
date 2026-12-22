import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { CopyObjectCommand, DeleteObjectsCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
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
  const storage = new S3PhotoStorage('rootine-photos-test', '', client);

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

describe('S3PhotoStorage reading, copying and deleting', () => {
  const send = jest.fn();
  const storage = new S3PhotoStorage('b', 'https://photos.example.com', { send } as unknown as S3Client);
  beforeEach(() => send.mockReset());

  it('inspects an object with a ranged read: size from Content-Range, first bytes from the body', async () => {
    send.mockResolvedValue({
      ContentRange: 'bytes 0-11/2004',
      Body: { transformToByteArray: () => Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])) },
    });

    const info = await storage.inspect('pending/u/x.jpg');

    expect(info).toEqual({ size: 2004, firstBytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) });
    const command = send.mock.calls[0][0] as GetObjectCommand;
    expect(command.input).toEqual({ Bucket: 'b', Key: 'pending/u/x.jpg', Range: 'bytes=0-11' });
  });

  it('returns null for an object that does not exist, and rethrows other errors', async () => {
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoSuchKey' }));
    expect(await storage.inspect('pending/u/none.jpg')).toBeNull();
    send.mockRejectedValueOnce(Object.assign(new Error('boom'), { name: 'InternalError' }));
    await expect(storage.inspect('pending/u/x.jpg')).rejects.toThrow('boom');
  });

  it('copies inside the bucket', async () => {
    send.mockResolvedValue({});
    await storage.copy('pending/u/x.jpg', 'photos/u/x.jpg');
    const command = send.mock.calls[0][0] as CopyObjectCommand;
    expect(command.input).toMatchObject({ Bucket: 'b', Key: 'photos/u/x.jpg', CopySource: 'b/pending/u/x.jpg' });
  });

  it('deletes in batches of at most 1000 and fails when S3 reports an error', async () => {
    send.mockResolvedValue({});
    await storage.remove(Array.from({ length: 1001 }, (_, i) => `photos/u/${i}.jpg`));
    expect(send).toHaveBeenCalledTimes(2);
    expect((send.mock.calls[0][0] as DeleteObjectsCommand).input.Delete?.Objects).toHaveLength(1000);

    send.mockResolvedValue({ Errors: [{ Key: 'photos/u/1.jpg' }] });
    await expect(storage.remove(['photos/u/1.jpg'])).rejects.toThrow('Could not delete 1 photo');
  });

  it('builds the photo address from the base URL, or the same site when there is none', () => {
    expect(storage.urlFor('photos/u/x.jpg')).toBe('https://photos.example.com/photos/u/x.jpg');
    expect(new S3PhotoStorage('b').urlFor('photos/u/x.jpg')).toBe('/photos/u/x.jpg');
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

  it('inspects, copies and removes files', async () => {
    const local = new LocalPhotoStorage(dir);
    expect(await local.inspect('pending/u1/abc.jpg')).toBeNull();

    await local.save('pending/u1/abc.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
    expect(await local.inspect('pending/u1/abc.jpg')).toEqual({
      size: 7,
      firstBytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
    });

    await local.copy('pending/u1/abc.jpg', 'photos/u1/abc.jpg');
    expect((await local.inspect('photos/u1/abc.jpg'))?.size).toBe(7);

    await local.remove(['pending/u1/abc.jpg', 'photos/u1/abc.jpg', 'photos/u1/never-existed.jpg']);
    expect(await local.inspect('pending/u1/abc.jpg')).toBeNull();
    expect(await local.inspect('photos/u1/abc.jpg')).toBeNull();
    expect(local.urlFor('photos/u1/abc.jpg')).toBe('/api/dev-photos/photos/u1/abc.jpg');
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
