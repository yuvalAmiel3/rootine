import { CopyObjectCommand, DeleteObjectsCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_TTL_SECONDS,
  type PhotoStorage,
  type PresignedUpload,
  type StoredObjectInfo,
} from './photo-storage';

export class S3PhotoStorage implements PhotoStorage {
  readonly kind = 's3';

  /** Credentials and region come from the environment (the Lambda role in production). */
  constructor(
    private readonly bucket: string,
    /** Where photo URLs point: empty for the same site (CloudFront routes /photos/*), or a full origin. */
    private readonly baseUrl = '',
    private readonly client = new S3Client({}),
  ) {}

  /**
   * A presigned POST (not PUT): S3 itself enforces the size range and the content type, so a
   * client cannot store anything else at this key. The form fields are part of the signed policy.
   */
  async createUpload(key: string): Promise<PresignedUpload> {
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.bucket,
      Key: key,
      Expires: UPLOAD_TTL_SECONDS,
      Fields: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' },
      Conditions: [['content-length-range', 1, MAX_UPLOAD_BYTES]],
    });
    return { url, fields };
  }

  async inspect(key: string): Promise<StoredObjectInfo | null> {
    try {
      // A ranged read: the first bytes, and the total size from Content-Range ("bytes 0-11/2004").
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: 'bytes=0-11' }));
      const size = Number(/\/(\d+)$/.exec(res.ContentRange ?? '')?.[1] ?? res.ContentLength ?? 0);
      return { size, firstBytes: Buffer.from(await res.Body!.transformToByteArray()) };
    } catch (error) {
      const { name, $metadata } = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (name === 'NoSuchKey' || $metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  async copy(fromKey: string, toKey: string): Promise<void> {
    // Content-Type and Cache-Control travel with the copy (the default metadata directive).
    await this.client.send(new CopyObjectCommand({ Bucket: this.bucket, Key: toKey, CopySource: `${this.bucket}/${fromKey}` }));
  }

  async remove(keys: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += 1000) {
      const res = await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
        }),
      );
      if (res.Errors?.length) throw new Error(`Could not delete ${res.Errors.length} photo(s) from storage`);
    }
  }

  urlFor(key: string): string {
    return `${this.baseUrl}/${key}`;
  }
}
