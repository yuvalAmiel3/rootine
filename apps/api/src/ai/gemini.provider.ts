import { Logger } from '@nestjs/common';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  LlmOutputError,
  LlmTimeoutError,
  LlmUnavailableError,
  type LlmProvider,
  type StructuredRequest,
} from './llm-provider';

export interface GeminiOptions {
  model: string;
  /** Hard limit for one call. Also sent to Google as the request deadline. */
  timeoutMs: number;
}

/**
 * The only file that knows the Gemini SDK. Verified against the real API (December 2026):
 * an image plus `responseJsonSchema` works on generateContent, the SDK has no default timeout
 * (so one is always set), a timeout surfaces as an AbortError (not an ApiError), and
 * API errors carry the HTTP status.
 */
export class GeminiProvider implements LlmProvider {
  readonly isConfigured = true;
  get modelName(): string {
    return this.options.model;
  }
  private readonly logger = new Logger(GeminiProvider.name);

  constructor(
    private readonly client: Pick<GoogleGenAI, 'models'>,
    private readonly options: GeminiOptions,
  ) {}

  async generateStructured<T>({ prompt, image, schema }: StructuredRequest<T>): Promise<T> {
    const { model, timeoutMs } = this.options;

    let text: string | undefined;
    try {
      const response = await this.client.models.generateContent({
        model,
        // The image goes before the text, as Google recommends for a single image.
        contents: [{ inlineData: { mimeType: image.mimeType, data: image.data.toString('base64') } }, { text: prompt }],
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: z.toJSONSchema(schema),
          abortSignal: AbortSignal.timeout(timeoutMs),
          // One attempt: the free quota is small and a retry would only spend more of it.
          httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } },
        },
      });
      if (response.promptFeedback?.blockReason) {
        throw new LlmOutputError(`The model refused the request (${response.promptFeedback.blockReason})`);
      }
      text = response.text;
    } catch (error) {
      throw this.translate(error);
    }

    if (!text) throw new LlmOutputError('The model returned an empty answer');

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new LlmOutputError('The model did not return valid JSON');
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      // Field paths only: the answer itself is not logged.
      const paths = parsed.error.issues.map((issue) => issue.path.join('.') || '(root)').join(', ');
      throw new LlmOutputError(`The model's answer does not match the schema (${paths})`);
    }
    return parsed.data;
  }

  /** Maps SDK and network errors onto our three error types. Never logs the image or the key. */
  private translate(error: unknown): Error {
    if (error instanceof LlmOutputError) return error;

    const name = error instanceof Error ? error.name : '';
    if (name === 'AbortError' || name === 'TimeoutError') return new LlmTimeoutError('Gemini did not answer in time');

    const status = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;
    if (status === 408 || status === 504) return new LlmTimeoutError(`Gemini timed out (HTTP ${status})`);

    // 429 quota, 5xx overloaded ("high demand"), 400/401/403 our key or request was refused,
    // and network failures (no status): all mean "not available right now".
    const detail = status === undefined ? name || 'network error' : `HTTP ${status}`;
    if (status === 400 || status === 401 || status === 403) {
      this.logger.error(`Gemini refused the request (${detail}). Check GEMINI_API_KEY and GEMINI_MODEL.`);
    } else {
      this.logger.warn(`Gemini is unavailable (${detail})`);
    }
    return new LlmUnavailableError(`Gemini is unavailable (${detail})`);
  }
}
