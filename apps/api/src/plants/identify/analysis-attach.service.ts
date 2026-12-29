import { Injectable, Logger } from '@nestjs/common';
import type { IdentificationCandidate, PlantAnalysisInput } from '@rootine/shared';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeScientificName } from '../species/normalize-scientific-name';
import { linkAnalysis } from './analysis-link';

/**
 * After a plant is added from a scan: links the saved analysis to the plant's first photo and, when
 * the user picked one of the candidates, gives the plant its species.
 */
@Injectable()
export class AnalysisAttachService {
  private readonly logger = new Logger(AnalysisAttachService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs after the plant and its photo are saved, in a transaction of its own, so a problem here can
   * never fail the add: it is logged and the plant stays as it was saved (with no history entry and no
   * species). The link, the species row and the plant's species are written together or not at all.
   *
   * Nothing the client says about the analysis is trusted except its id and the pick: whose it is,
   * whether it is still free, the candidates and so the species come from what the server saved.
   */
  async attach(userId: string, plantId: string, photoId: string, analysis: PlantAnalysisInput): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const linked = await linkAnalysis(tx, { userId, analysisId: analysis.id, photoId, chosenIndex: analysis.chosenIndex });
        if (!linked || linked.chosenIndex === null) return; // not linked, or typed by hand: no species
        const picked = linked.candidates[linked.chosenIndex];
        const species = picked && (await this.speciesFor(tx, picked));
        if (species) await tx.plant.update({ where: { id: plantId, userId }, data: { speciesId: species.id } });
      });
    } catch (error) {
      this.logger.error('Could not link the analysis to the new plant', error instanceof Error ? error.stack : String(error));
    }
  }

  /**
   * After a new photo of an existing plant is saved: links the saved scan to that photo, so it shows in
   * the plant's history. Same rules as `attach` (only the caller's own scan, only while it is free, one
   * winner when two requests race), with two differences: a scan that found no plant is not linked (it
   * says nothing about this plant), and the plant's species is never touched (no pick, no species row).
   * Never throws: the photo is already saved, so a problem here is logged and the photo stays.
   */
  async attachToPhoto(userId: string, photoId: string, analysisId: string): Promise<void> {
    try {
      const scan = await this.prisma.analysis.findFirst({ where: { id: analysisId, userId, photoId: null }, select: { isPlant: true } });
      if (!scan?.isPlant) return; // missing, someone else's, already used, or no plant in it
      await linkAnalysis(this.prisma, { userId, analysisId, photoId, chosenIndex: null });
    } catch (error) {
      this.logger.error('Could not link the analysis to the new photo', error instanceof Error ? error.stack : String(error));
    }
  }

  /**
   * The shared species row for a candidate, created if it is new. Null when the candidate has no
   * usable scientific name (nothing to key a row on). An existing row is never changed: names only,
   * the first spelling of the common name stays. Two requests creating the same species at once are
   * fine: the insert skips a row that exists (ON CONFLICT DO NOTHING) and the row is read back.
   */
  private async speciesFor(tx: Prisma.TransactionClient, candidate: IdentificationCandidate): Promise<{ id: string } | null> {
    const scientificName = candidate.scientificName ? normalizeScientificName(candidate.scientificName) : null;
    if (!scientificName) return null;
    await tx.species.createMany({ data: [{ scientificName, commonName: candidate.commonName }], skipDuplicates: true });
    return tx.species.findUniqueOrThrow({ where: { scientificName }, select: { id: true } });
  }
}
