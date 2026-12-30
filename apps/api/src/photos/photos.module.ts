import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnalysisAttachModule } from '../plants/identify/analysis-attach.module';
import { ENV, type Env } from '../config/env';
import { createPhotoStorage } from './create-photo-storage';
import { DevPhotosController } from './dev-photos.controller';
import { PhotoAttachService } from './photo-attach.service';
import { PHOTO_STORAGE } from './photo-storage';
import { PhotoUploadService } from './photo-upload.service';
import { PhotoUploadsController } from './photo-uploads.controller';
import { PlantPhotosController } from './plant-photos.controller';
import { PlantPhotosService } from './plant-photos.service';

@Module({
  imports: [AuthModule, AnalysisAttachModule],
  controllers: [PhotoUploadsController, PlantPhotosController, DevPhotosController],
  providers: [PhotoUploadService, PhotoAttachService, PlantPhotosService, { provide: PHOTO_STORAGE, inject: [ENV], useFactory: (env: Env) => createPhotoStorage(env) }],
  exports: [PHOTO_STORAGE, PhotoAttachService],
})
export class PhotosModule {}
