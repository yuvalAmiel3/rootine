import { Controller, HttpException, Inject, Post, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type { PhotoUploadResponse } from '@rootine/shared';
import type { Response } from 'express';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { QuotaExceededError, type QuotaScope } from '../plants/identify/identification-quota.service';
import { PHOTO_STORAGE, pendingKey, type PhotoStorage } from './photo-storage';
import { PhotoUploadService } from './photo-upload.service';

const QUOTA_MESSAGES: Partial<Record<QuotaScope, string>> = {
  day: "You've reached today's photo upload limit. Try again tomorrow.",
  'demo-session-day': "You've used your demo photo uploads for today. Sign up to save more photos.",
  'demo-day': "The demo's daily photo limit has been reached. Try again later.",
};

@Controller('photo-uploads')
@UseGuards(AuthGuard)
export class PhotoUploadsController {
  constructor(
    private readonly uploads: PhotoUploadService,
    @Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage | null,
  ) {}

  /**
   * Permission to store one photo: nothing is stored yet and nothing is attached to a plant. The
   * browser sends the photo straight to storage, then names `uploadId` when it saves the plant.
   */
  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PhotoUploadResponse> {
    if (!this.storage) throw new ServiceUnavailableException('Saving photos is not available right now.');

    let uploadId: string;
    try {
      uploadId = await this.uploads.create(req.auth);
    } catch (error) {
      if (!(error instanceof QuotaExceededError)) throw error;
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw new HttpException(
        { statusCode: 429, error: 'Too Many Requests', message: QUOTA_MESSAGES[error.scope] ?? 'Too many uploads. Try again later.' },
        429,
      );
    }
    const { url, fields } = await this.storage.createUpload(pendingKey(req.auth.user.id, uploadId));
    return { uploadId, url, fields };
  }
}
