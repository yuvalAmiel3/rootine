import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import {
  addPlantPhotoSchema,
  idParamSchema,
  photoParamSchema,
  type AddPlantPhotoInput,
  type IdParam,
  type PhotoParam,
  type PlantPhotoListResponse,
  type PlantPhotoResponse,
} from '@rootine/shared';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedSession } from '../auth/session.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PlantPhotosService } from './plant-photos.service';

@Controller('plants/:id/photos')
@UseGuards(AuthGuard)
export class PlantPhotosController {
  constructor(private readonly photos: PlantPhotosService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
  ): Promise<PlantPhotoListResponse> {
    return { items: await this.photos.list(user.id, params.id) };
  }

  /** Attaches an upload made through POST /api/photo-uploads to the plant. */
  @Post()
  async add(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
    @Body(new ZodValidationPipe(addPlantPhotoSchema)) body: AddPlantPhotoInput,
  ): Promise<PlantPhotoResponse> {
    return { photo: await this.photos.add(user.id, params.id, body) };
  }

  @Delete(':photoId')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(photoParamSchema)) params: PhotoParam,
  ): Promise<void> {
    await this.photos.remove(user.id, params.id, params.photoId);
  }
}
