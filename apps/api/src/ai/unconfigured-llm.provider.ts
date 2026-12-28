import { LlmUnavailableError, type LlmProvider } from './llm-provider';

/** Stands in when GEMINI_API_KEY is not set, so the app boots (CI, local dev) without one. */
export class UnconfiguredLlmProvider implements LlmProvider {
  readonly isConfigured = false;
  readonly modelName = 'none';

  generateStructured<T>(): Promise<T> {
    return Promise.reject(new LlmUnavailableError('No LLM API key is configured'));
  }
}
