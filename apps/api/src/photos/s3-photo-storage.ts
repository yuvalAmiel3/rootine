import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { MAX_UPLOAD_BYTES, UPLOAD_TTL_SECONDS, type PhotoStorage, type PresignedUpload } from './photo-storage';

export class S3PhotoStorage implements PhotoStorage {
  readonly kind = 's3';

  /** Credentials and region come from the environment (the Lambda role in production). */
  constructor(
    private readonly bucket: string,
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
}
