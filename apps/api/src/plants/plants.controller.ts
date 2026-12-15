import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  idParamSchema,
  listPlantsQuerySchema,
  type IdParam,
  type ListPlantsQuery,
  type PlantListResponse,
  type PlantResponse,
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
}
