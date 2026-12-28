import {
  BadGatewayException,
  BadRequestException,
  Controller,
  GatewayTimeoutException,
  HttpCode,
  HttpException,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { IdentifyResponse } from '@rootine/shared';
import type { Response } from 'express';
// Type-only: loads @types/multer, which declares the global Express.Multer.File used below.
import type {} from 'multer';
import { LlmOutputError, LlmTimeoutError, LlmUnavailableError } from '../../ai/llm-provider';
import { AuthGuard, type AuthenticatedRequest } from '../../auth/auth.guard';
import { AnalysisService } from './analysis.service';
import { IdentificationQuotaService, QuotaExceededError, type QuotaScope } from './identification-quota.service';
import { detectImageType } from './image-type';
import { PlantIdentificationService } from './plant-identification.service';

/** The browser shrinks photos to a few hundred KB first; this is the ceiling, well under Lambda's 6 MB. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

const QUOTA_MESSAGES: Record<QuotaScope, string> = {
  minute: 'You are identifying plants too fast. Try again in a minute.',
  day: "You've reached today's identification limit. Try again tomorrow, or type the species yourself.",
  'demo-session-day': "You've used your demo identifications for today. Sign up to keep identifying, or type the species yourself.",
  'demo-day': "The demo's daily identification limit has been reached. Try again later, or type the species yourself.",
};
const UNAVAILABLE = 'Plant identification is not available right now. Try again later, or type the species yourself.';

@Controller('plants/identify')
@UseGuards(AuthGuard)
export class PlantIdentificationController {
  constructor(
    private readonly identification: PlantIdentificationService,
    private readonly quota: IdentificationQuotaService,
    private readonly analyses: AnalysisService,
  ) {}

  /**
   * multipart/form-data with one image in the field "photo". The photo is not stored: the bytes go to
   * the model and are dropped. The answer is saved as an analysis with no photo yet (the client sends
   * its `analysisId` when the plant is added) and the client pre-fills a form the user confirms.
   * multer keeps the file in memory and answers 413 above MAX_PHOTO_BYTES and 400 for a wrong field.
   */
  @Post()
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }))
  async identify(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<IdentifyResponse> {
    // Cheapest checks first; only a valid photo for an available service takes a quota slot.
    if (!this.identification.isAvailable) throw new ServiceUnavailableException(UNAVAILABLE);
    if (!photo) throw new BadRequestException('Attach a photo in the "photo" field.');
    const mimeType = detectImageType(photo.buffer);
    if (!mimeType) throw new UnsupportedMediaTypeException('Use a JPEG, PNG or WebP photo.');

    try {
      await this.quota.reserve(req.auth);
    } catch (error) {
      if (!(error instanceof QuotaExceededError)) throw error;
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw new HttpException({ statusCode: 429, error: 'Too Many Requests', message: QUOTA_MESSAGES[error.scope] }, 429);
    }

    const startedAt = Date.now();
    let result;
    try {
      result = await this.identification.identify({ mimeType, data: photo.buffer });
    } catch (error) {
      if (error instanceof LlmTimeoutError) throw new GatewayTimeoutException('Identification took too long. Try again.');
      if (error instanceof LlmUnavailableError) throw new ServiceUnavailableException(UNAVAILABLE);
      if (error instanceof LlmOutputError) throw new BadGatewayException('Could not read the identification result. Try again.');
      throw error;
    }

    // Best effort: a failed save never takes the answer away (it already used a quota slot).
    const analysisId = await this.analyses.save(req.auth.user.id, result, Date.now() - startedAt);
    return analysisId ? { ...result, analysisId } : result;
  }
}
