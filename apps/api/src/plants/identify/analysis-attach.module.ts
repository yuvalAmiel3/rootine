import { Module } from '@nestjs/common';
import { AnalysisAttachService } from './analysis-attach.service';

// Linking a saved scan to a photo is needed both when a plant is added (PlantsModule) and when a new
// photo is added to a plant (PhotosModule). PlantsModule already imports PhotosModule, so the service
// lives in a module of its own that both can import.
@Module({ providers: [AnalysisAttachService], exports: [AnalysisAttachService] })
export class AnalysisAttachModule {}
