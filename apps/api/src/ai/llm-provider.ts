import type { ZodType } from 'zod';

/** An image as raw bytes. mimeType is what the bytes really are (checked by the caller). */
export interface LlmImage {
  mimeType: string;
  data: Buffer;
}

export interface StructuredRequest<T> {
  prompt: string;
  image: LlmImage;
  /** The answer must match this schema. It is also sent to the model as a JSON schema. */
  schema: ZodType<T>;
}

/**
 * The only way the app talks to a language model (CLAUDE.md: LLM calls go through src/ai).
 * Implementations must validate the model's answer against `request.schema` and throw one of
 * the Llm*Error classes below, so callers never see SDK-specific errors.
 */
export interface LlmProvider {
  /** False when no API key is set: callers answer "not available" before spending a quota slot. */
  readonly isConfigured: boolean;
  /** The model that answers, saved with each analysis so a result can be tied to what produced it. */
  readonly modelName: string;
  generateStructured<T>(request: StructuredRequest<T>): Promise<T>;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

/** Not configured, quota exhausted, provider overloaded or down, or our key/request was refused. */
export class LlmUnavailableError extends Error {
  override name = 'LlmUnavailableError';
}

/** The model did not answer in time. */
export class LlmTimeoutError extends Error {
  override name = 'LlmTimeoutError';
}

/** The model answered, but not with usable output (blocked, empty, not JSON, wrong shape). */
export class LlmOutputError extends Error {
  override name = 'LlmOutputError';
}
