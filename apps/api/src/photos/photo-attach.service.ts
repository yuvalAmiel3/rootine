import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';
import { detectImageType } from '../plants/identify/image-type';
import { PrismaService } from '../prisma/prisma.service';
import { demoSeedUrl, isDemoSeedKey } from './demo-seed';
import { MAX_UPLOAD_BYTES, PHOTO_STORAGE, pendingKey, photoKey, type PhotoStorage } from './photo-storage';

/**
 * Turns an upload the user made into a photo that belongs to a plant. It is split in steps so the
 * caller can put the database writes in its own transaction: `prepare` checks and copies the file,
 * `consume` marks the upload used (inside the transaction), `discard` cleans up.
 */
@Injectable()
export class PhotoAttachService {
  private readonly logger = new Logger(PhotoAttachService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage | null,
  ) {}

  /** The address of a stored photo. Without storage no photo can exist, so this is only a fallback. */
  urlFor(storageKey: string): string {
    if (isDemoSeedKey(storageKey)) return demoSeedUrl(storageKey); // a static image of the web app, not in storage
    return this.storage ? this.storage.urlFor(storageKey) : `/${storageKey}`;
  }

  /**
   * Checks that `uploadId` was issued to this user, is unused, and that a JPEG of an allowed size
   * is really in storage (the browser could have skipped the upload, or sent something else, since
   * S3 cannot check what the bytes are). Then copies it to its permanent key.
   * The key has its own random id, so two requests using the same upload never share a file.
   */
  async prepare(userId: string, uploadId: string): Promise<{ photoId: string; storageKey: string }> {
    if (!this.storage) throw new ServiceUnavailableException('Saving photos is not available right now.');

    const upload = await this.prisma.photoUpload.findFirst({
      where: { id: uploadId, userId, consumedAt: null },
      select: { id: true },
    });
    // Someone else's upload id looks exactly like one that does not exist.
    if (!upload) throw new NotFoundException('Photo upload not found');

    const pending = pendingKey(userId, uploadId);
    const info = await this.storage.inspect(pending);
    if (!info) throw new BadRequestException('The photo was not uploaded. Upload it first, then save the plant.');
    if (info.size > MAX_UPLOAD_BYTES || detectImageType(info.firstBytes) !== 'image/jpeg') {
      throw new BadRequestException('The photo must be a JPEG of at most 1 MB.');
    }

    const photoId = randomUUID();
    const storageKey = photoKey(userId, photoId);
    await this.storage.copy(pending, storageKey);
    return { photoId, storageKey };
  }

  /** Marks the upload used, inside the caller's transaction. An upload can be attached once. */
  async consume(tx: Prisma.TransactionClient, userId: string, uploadId: string): Promise<void> {
    const { count } = await tx.photoUpload.updateMany({
      where: { id: uploadId, userId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (count !== 1) throw new ConflictException('This photo upload was already used');
  }

  /**
   * Deletes stored files. Never throws: the database is already right, and a leftover file only
   * costs space. Pending uploads also expire by themselves after a day; photos have no such backstop.
   */
  async discard(allKeys: string[]): Promise<void> {
    // The demo history photos have no file here and are shared by every night's re-seed: never delete them,
    // whatever asks (the nightly reset, a visitor deleting the photo or the plant).
    const keys = allKeys.filter((key) => !isDemoSeedKey(key));
    if (!this.storage || keys.length === 0) return;
    try {
      await this.storage.remove(keys);
    } catch (error) {
      this.logger.warn(`Could not delete ${keys.length} photo file(s): ${(error as Error).message}`);
    }
  }
}
