import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { idParamSchema, type IdParam, type PlantHistoryResponse } from '@rootine/shared';
import { AuthGuard } from '../../auth/auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import type { AuthenticatedSession } from '../../auth/session.service';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PlantHistoryService } from './plant-history.service';

@Controller('plants/:id/history')
@UseGuards(AuthGuard)
export class PlantHistoryController {
  constructor(private readonly history: PlantHistoryService) {}

  /** The plant's photos with their scans, newest first, plus its status, recovery and default comparison. */
  @Get()
  get(
    @CurrentUser() user: AuthenticatedSession['user'],
    @Param(new ZodValidationPipe(idParamSchema)) params: IdParam,
  ): Promise<PlantHistoryResponse> {
    return this.history.get(user.id, params.id);
  }
}
