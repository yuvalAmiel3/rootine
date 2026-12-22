import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
// Type-only: loads @types/multer, which declares the global Express.Multer.File used below.
import type {} from 'multer';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { detectImageType } from '../plants/identify/image-type';
import { LocalPhotoStorage } from './local-photo-storage';
import { MAX_UPLOAD_BYTES, PHOTO_STORAGE, type PhotoStorage } from './photo-storage';

const UUID = '[0-9a-f-]{36}';

/**
 * Stands in for S3 and CloudFront in local development: the "presigned" upload of LocalPhotoStorage
 * points here, and saved photos are shown from here. With any other storage these routes do not
 * exist (404). Like S3's policy, the upload fixes the key to one the user was given and caps the
 * size; unlike S3 it also checks that the bytes are a JPEG.
 */
@Controller('dev-photos')
export class DevPhotosController {
  constructor(@Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage | null) {}

  @Post()
  @UseGuards(AuthGuard)
  @HttpCode(204)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(
    @Req() req: AuthenticatedRequest,
    @Body('key') key: unknown,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<void> {
    if (!(this.storage instanceof LocalPhotoStorage)) throw new NotFoundException();
    const mine = new RegExp(`^pending/${req.auth.user.id}/${UUID}\\.jpg$`);
    if (typeof key !== 'string' || !mine.test(key)) throw new BadRequestException('Invalid key.');
    if (!file) throw new BadRequestException('Attach the photo in the "file" field.');
    if (detectImageType(file.buffer) !== 'image/jpeg') throw new UnsupportedMediaTypeException('Use a JPEG photo.');
    await this.storage.save(key, file.buffer);
  }

  /** Shows a saved photo, like CloudFront does in production: public, for anyone with the link. */
  @Get('photos/:userId/:file')
  show(@Param('userId') userId: string, @Param('file') file: string, @Res() res: Response): void {
    if (!(this.storage instanceof LocalPhotoStorage)) throw new NotFoundException();
    if (!new RegExp(`^${UUID}$`).test(userId) || !new RegExp(`^${UUID}\\.jpg$`).test(file)) throw new NotFoundException();
    res.type('image/jpeg').setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(this.storage.pathFor(`photos/${userId}/${file}`), (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  }
}
