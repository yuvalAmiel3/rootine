import { Logger } from '@nestjs/common';
import type { IdentificationResult } from '@rootine/shared';
import type { LlmProvider } from '../../ai/llm-provider';
import type { PrismaService } from '../../prisma/prisma.service';
import { AnalysisService } from './analysis.service';
import { IDENTIFY_PROMPT_VERSION } from './plant-identification.service';

const result: IdentificationResult = {
  isPlant: true,
  candidates: [{ commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 }],
  note: null,
  condition: { status: 'symptom', symptoms: ['brown_tips'], note: 'Some tips are brown.' },
};

function serviceWith(create: jest.Mock) {
  const prisma = { analysis: { create } } as unknown as PrismaService;
  const llm = { modelName: 'test-model' } as unknown as LlmProvider;
  return new AnalysisService(prisma, llm);
}

describe('AnalysisService.save', () => {
  afterEach(() => jest.restoreAllMocks());

  it('saves the result with who asked, what produced it and how long it took, and returns the id', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'analysis-1' });

    await expect(serviceWith(create).save('user-1', result, 812.6)).resolves.toBe('analysis-1');

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        model: 'test-model',
        promptVersion: IDENTIFY_PROMPT_VERSION,
        latencyMs: 813,
        isPlant: true,
        candidates: result.candidates,
        topConfidence: 0.9,
        conditionStatus: 'symptom',
        symptoms: ['brown_tips'],
        note: null,
        conditionNote: 'Some tips are brown.',
      },
      select: { id: true },
    });
  });

  it('never saves a photo: the analysis starts unlinked', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'a' });

    await serviceWith(create).save('user-1', result, 10);

    expect(create.mock.calls[0][0].data).not.toHaveProperty('photoId');
  });

  it('does not save a negative time (a clock that went back)', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'a' });

    await serviceWith(create).save('user-1', result, -5);

    expect(create.mock.calls[0][0].data.latencyMs).toBe(0);
  });

  it('returns null and logs when the database fails, instead of throwing', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const create = jest.fn().mockRejectedValue(new Error('connection lost'));

    await expect(serviceWith(create).save('user-1', result, 10)).resolves.toBeNull();

    expect(error).toHaveBeenCalledWith('Could not save the analysis', expect.stringContaining('connection lost'));
  });
});
