import { ApiError } from '@google/genai';
import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { GeminiProvider } from './gemini.provider';
import { LlmOutputError, LlmTimeoutError, LlmUnavailableError } from './llm-provider';

const schema = z.object({ ok: z.boolean() });
const image = { mimeType: 'image/jpeg', data: Buffer.from('fake-image-bytes') };
const request = { prompt: 'Describe it.', image, schema };
const options = { model: 'test-model', timeoutMs: 5000 };

// A stand-in for the SDK client: no network, the answer is whatever the test says.
function providerReturning(answer: () => unknown) {
  const generateContent = jest.fn(() => Promise.resolve().then(answer));
  const client = { models: { generateContent } } as unknown as ConstructorParameters<typeof GeminiProvider>[0];
  return { provider: new GeminiProvider(client, options), generateContent };
}
const answerWith = (text: string | undefined, extra: object = {}) => () => ({ text, ...extra });

describe('GeminiProvider', () => {
  let errorLog: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('says which model it uses, so an analysis can be saved with it', () => {
    expect(providerReturning(answerWith('{}')).provider.modelName).toBe('test-model');
  });

  it('sends the image then the prompt, asks for JSON in the schema, and returns the validated answer', async () => {
    const { provider, generateContent } = providerReturning(answerWith('{"ok":true}'));

    await expect(provider.generateStructured(request)).resolves.toEqual({ ok: true });

    expect(generateContent).toHaveBeenCalledTimes(1);
    const [params] = generateContent.mock.calls[0] as unknown as [
      { model: string; contents: unknown[]; config: Record<string, unknown> },
    ];
    expect(params.model).toBe('test-model');
    expect(params.contents).toEqual([
      { inlineData: { mimeType: 'image/jpeg', data: image.data.toString('base64') } },
      { text: 'Describe it.' },
    ]);
    expect(params.config.responseMimeType).toBe('application/json');
    expect(params.config.responseJsonSchema).toEqual(z.toJSONSchema(schema));
    expect(params.config.abortSignal).toBeInstanceOf(AbortSignal);
    expect(params.config.httpOptions).toEqual({ timeout: 5000, retryOptions: { attempts: 1 } });
  });

  describe('unusable answers (LlmOutputError)', () => {
    it.each([
      ['an empty answer', answerWith(undefined)],
      ['text that is not JSON', answerWith('Sure! It is a plant.')],
      ['JSON of the wrong shape', answerWith('{"ok":"yes"}')],
      ['a blocked request', answerWith(undefined, { promptFeedback: { blockReason: 'SAFETY' } })],
    ])('rejects %s', async (_label, answer) => {
      const { provider } = providerReturning(answer);
      await expect(provider.generateStructured(request)).rejects.toBeInstanceOf(LlmOutputError);
    });

    it('names the offending fields but does not repeat the model output', async () => {
      const { provider } = providerReturning(answerWith('{"ok":"secret-looking-text"}'));
      const error = await provider.generateStructured(request).catch((e: Error) => e);
      expect((error as Error).message).toContain('ok');
      expect((error as Error).message).not.toContain('secret-looking-text');
    });
  });

  describe('provider failures', () => {
    const apiError = (status: number) => new ApiError({ message: `HTTP ${status}`, status });
    const failing = (error: Error) => providerReturning(() => Promise.reject(error)).provider;

    it.each([429, 500, 503, 400, 403])('treats HTTP %s as "unavailable"', async (status) => {
      await expect(failing(apiError(status)).generateStructured(request)).rejects.toBeInstanceOf(LlmUnavailableError);
    });

    it.each([504, 408])('treats HTTP %s as a timeout', async (status) => {
      await expect(failing(apiError(status)).generateStructured(request)).rejects.toBeInstanceOf(LlmTimeoutError);
    });

    it.each(['AbortError', 'TimeoutError'])('treats a %s (our own timeout) as a timeout', async (name) => {
      const error = Object.assign(new Error('aborted'), { name });
      await expect(failing(error).generateStructured(request)).rejects.toBeInstanceOf(LlmTimeoutError);
    });

    it('treats a network failure as "unavailable"', async () => {
      await expect(failing(new TypeError('fetch failed')).generateStructured(request)).rejects.toBeInstanceOf(
        LlmUnavailableError,
      );
    });

    it('logs a refused key or request as an error, not just a warning', async () => {
      await failing(apiError(400)).generateStructured(request).catch(() => undefined);
      expect(errorLog).toHaveBeenCalledWith(expect.stringContaining('GEMINI_API_KEY'));
    });
  });
});
