import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
  Req,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
// Type-only: loads @types/multer, which declares the global Express.Multer.File used below.
import type {} from 'multer';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { detectImageType } from '../plants/identify/image-type';
import { LocalPhotoStorage } from './local-photo-storage';
import { MAX_UPLOAD_BYTES, PHOTO_STORAGE, type PhotoStorage } from './photo-storage';

/**
 * Stands in for S3 in local development: the "presigned" upload of LocalPhotoStorage points here.
 * With any other storage this route does not exist (404). Like S3's policy it fixes the key to one
 * the user was given and caps the size; unlike S3 it also checks that the bytes are a JPEG.
 */
@Controller('dev-photos')
@UseGuards(AuthGuard)
export class DevPhotosController {
  constructor(@Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage | null) {}

  @Post()
  @HttpCode(204)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(
    @Req() req: AuthenticatedRequest,
    @Body('key') key: unknown,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<void> {
    if (!(this.storage instanceof LocalPhotoStorage)) throw new NotFoundException();
    const mine = new RegExp(`^pending/${req.auth.user.id}/[0-9a-f-]{36}\\.jpg$`);
    if (typeof key !== 'string' || !mine.test(key)) throw new BadRequestException('Invalid key.');
    if (!file) throw new BadRequestException('Attach the photo in the "file" field.');
    if (detectImageType(file.buffer) !== 'image/jpeg') throw new UnsupportedMediaTypeException('Use a JPEG photo.');
    await this.storage.save(key, file.buffer);
  }
}
