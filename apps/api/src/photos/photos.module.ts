import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ENV, type Env } from '../config/env';
import { createPhotoStorage } from './create-photo-storage';
import { DevPhotosController } from './dev-photos.controller';
import { PHOTO_STORAGE } from './photo-storage';
import { PhotoUploadService } from './photo-upload.service';
import { PhotoUploadsController } from './photo-uploads.controller';

@Module({
  imports: [AuthModule],
  controllers: [PhotoUploadsController, DevPhotosController],
  providers: [PhotoUploadService, { provide: PHOTO_STORAGE, inject: [ENV], useFactory: (env: Env) => createPhotoStorage(env) }],
  exports: [PHOTO_STORAGE],
})
export class PhotosModule {}
