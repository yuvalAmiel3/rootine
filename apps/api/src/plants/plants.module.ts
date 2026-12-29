import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { PhotosModule } from '../photos/photos.module';
import { PlantHistoryController } from './history/plant-history.controller';
import { PlantHistoryService } from './history/plant-history.service';
import { AnalysisAttachService } from './identify/analysis-attach.service';
import { AnalysisPurgeService } from './identify/analysis-purge.service';
import { AnalysisService } from './identify/analysis.service';
import { IdentificationQuotaService } from './identify/identification-quota.service';
import { PlantIdentificationController } from './identify/plant-identification.controller';
import { PlantIdentificationService } from './identify/plant-identification.service';
import { DemoResetService } from './demo-reset.service';
import { PlantsController } from './plants.controller';
import { PlantsService } from './plants.service';

@Module({
  imports: [AuthModule, AiModule, PhotosModule],
  controllers: [PlantsController, PlantIdentificationController, PlantHistoryController],
  providers: [PlantsService, PlantIdentificationService, AnalysisService, AnalysisAttachService, AnalysisPurgeService, IdentificationQuotaService, DemoResetService, PlantHistoryService],
})
export class PlantsModule {}
