import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createPlantSchema,
  idParamSchema,
  listPlantsQuerySchema,
  updatePlantSchema,
  type CreatePlantInput,
  type IdParam,
  type ListPlantsQuery,
  type PlantListResponse,
  type PlantResponse,
  type UpdatePlantInput,
} from '@rootine/shared';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedSession } from '../auth/session.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PlantsService } from './plants.service';

@Controller('plants')
@UseGuards(AuthGuard)
export class PlantsController {
  constructor(private readonly plants: PlantsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Query(new ZodValidationPipe(listPlantsQuerySchema)) query: ListPlantsQuery,
  ): Promise<PlantListResponse> {
    return { items: await this.plants.list(user.id, query) };
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
  ): Promise<PlantResponse> {
    return { plant: await this.plants.get(user.id, params.id) };
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Body(new ZodValidationPipe(createPlantSchema)) body: CreatePlantInput,
  ): Promise<PlantResponse> {
    return { plant: await this.plants.create(user.id, body) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
    @Body(new ZodValidationPipe(updatePlantSchema)) body: UpdatePlantInput,
  ): Promise<PlantResponse> {
    return { plant: await this.plants.update(user.id, params.id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
  ): Promise<void> {
    await this.plants.remove(user.id, params.id);
  }
}
