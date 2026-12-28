import { Inject, Injectable, Logger } from '@nestjs/common';
import type { IdentificationResult } from '@rootine/shared';
import { LLM_PROVIDER, type LlmProvider } from '../../ai/llm-provider';
import { PrismaService } from '../../prisma/prisma.service';
import { toAnalysisData } from './analysis-data';
import { IDENTIFY_PROMPT_VERSION } from './plant-identification.service';

/**
 * Saves what the model said about a scan, with what produced it. The row has no photo yet: it is
 * linked to the photo when the plant is added, and an analysis that never is gets deleted after 7 days.
 */
@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  /**
   * The id of the saved analysis, or null if saving failed. It never throws: the answer already cost
   * a quota slot, so a database problem must not take it away. The user can still add the plant,
   * only without a history entry.
   */
  async save(userId: string, result: IdentificationResult, latencyMs: number): Promise<string | null> {
    try {
      const { id } = await this.prisma.analysis.create({
        data: {
          userId,
          model: this.llm.modelName,
          promptVersion: IDENTIFY_PROMPT_VERSION,
          latencyMs: Math.max(0, Math.round(latencyMs)),
          ...toAnalysisData(result),
        },
        select: { id: true },
      });
      return id;
    } catch (error) {
      this.logger.error('Could not save the analysis', error instanceof Error ? error.stack : String(error));
      return null;
    }
  }
}
