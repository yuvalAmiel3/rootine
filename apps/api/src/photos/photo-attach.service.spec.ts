import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { PhotoAttachService } from './photo-attach.service';
import { MAX_UPLOAD_BYTES, type PhotoStorage } from './photo-storage';

const JPEG_START = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe('PhotoAttachService', () => {
  const findUpload = jest.fn();
  const prisma = { photoUpload: { findFirst: findUpload } } as unknown as PrismaService;
  const storage = {
    kind: 'local' as const,
    createUpload: jest.fn(),
    inspect: jest.fn(),
    copy: jest.fn(),
    remove: jest.fn(),
    urlFor: jest.fn((key: string) => `/x/${key}`),
  };
  const service = new PhotoAttachService(prisma, storage as unknown as PhotoStorage);

  beforeEach(() => {
    jest.clearAllMocks();
    findUpload.mockResolvedValue({ id: 'up1' });
    storage.inspect.mockResolvedValue({ size: 2000, firstBytes: JPEG_START });
  });

  describe('prepare', () => {
    it("copies the user's pending upload to a new permanent key in the user's folder", async () => {
      const { photoId, storageKey } = await service.prepare('u1', 'up1');

      expect(storageKey).toBe(`photos/u1/${photoId}.jpg`);
      expect(photoId).not.toBe('up1'); // its own id, so two saves of one upload never share a file
      expect(storage.copy).toHaveBeenCalledWith('pending/u1/up1.jpg', storageKey);
      expect(findUpload).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'up1', userId: 'u1', consumedAt: null } }));
    });

    it('answers 404 for an upload that is not the caller\'s, is unknown, or is used up', async () => {
      findUpload.mockResolvedValue(null);
      await expect(service.prepare('u1', 'up1')).rejects.toBeInstanceOf(NotFoundException);
      expect(storage.copy).not.toHaveBeenCalled();
    });

    it('rejects an upload whose file never arrived', async () => {
      storage.inspect.mockResolvedValue(null);
      await expect(service.prepare('u1', 'up1')).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.copy).not.toHaveBeenCalled();
    });

    it('rejects bytes that are not a JPEG, whatever the upload claimed', async () => {
      storage.inspect.mockResolvedValue({ size: 2000, firstBytes: PNG_START });
      await expect(service.prepare('u1', 'up1')).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.copy).not.toHaveBeenCalled();
    });

    it('rejects a file over the size limit', async () => {
      storage.inspect.mockResolvedValue({ size: MAX_UPLOAD_BYTES + 1, firstBytes: JPEG_START });
      await expect(service.prepare('u1', 'up1')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('answers 503 when no storage is configured', async () => {
      const without = new PhotoAttachService(prisma, null);
      await expect(without.prepare('u1', 'up1')).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('consume', () => {
    const tx = (count: number) => ({ photoUpload: { updateMany: jest.fn().mockResolvedValue({ count }) } });

    it('marks an unused upload as used', async () => {
      const t = tx(1);
      await service.consume(t as never, 'u1', 'up1');
      expect(t.photoUpload.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'up1', userId: 'u1', consumedAt: null } }),
      );
    });

    it('answers 409 when the upload was used in the meantime', async () => {
      await expect(service.consume(tx(0) as never, 'u1', 'up1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('discard', () => {
    it('removes the files', async () => {
      await service.discard(['photos/u1/a.jpg']);
      expect(storage.remove).toHaveBeenCalledWith(['photos/u1/a.jpg']);
    });

    it('never throws: a failed delete is logged, not raised', async () => {
      storage.remove.mockRejectedValueOnce(new Error('S3 down'));
      await expect(service.discard(['photos/u1/a.jpg'])).resolves.toBeUndefined();
    });

    it('does nothing for no keys or no storage', async () => {
      await service.discard([]);
      await new PhotoAttachService(prisma, null).discard(['photos/u1/a.jpg']);
      expect(storage.remove).not.toHaveBeenCalled();
    });
  });

  describe('the demo history photos (demo-seed/)', () => {
    it('never asks storage to delete them, however they are mixed with real keys', async () => {
      await service.discard(['demo-seed/monty-sick.webp', 'photos/u1/a.jpg', 'demo-seed/monty-healthy.webp']);

      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(storage.remove).toHaveBeenCalledWith(['photos/u1/a.jpg']);
    });

    it('does not call storage at all when only demo keys are given', async () => {
      await service.discard(['demo-seed/monty-sick.webp']);

      expect(storage.remove).not.toHaveBeenCalled();
    });

    it('does not mistake a real key that merely contains the prefix for one', async () => {
      await service.discard(['photos/u1/demo-seed/a.jpg']);

      expect(storage.remove).toHaveBeenCalledWith(['photos/u1/demo-seed/a.jpg']);
    });

    it('serves them from the web app\'s /demo folder, not from storage', () => {
      expect(service.urlFor('demo-seed/monty-sick.webp')).toBe('/demo/monty-sick.webp');
      expect(new PhotoAttachService(prisma, null).urlFor('demo-seed/monty-sick.webp')).toBe('/demo/monty-sick.webp');
      expect(storage.urlFor).not.toHaveBeenCalled();
    });
  });

  it('builds photo addresses from the storage', () => {
    expect(service.urlFor('photos/u1/a.jpg')).toBe('/x/photos/u1/a.jpg');
  });
});
