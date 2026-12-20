import { GoogleGenAI } from '@google/genai';
import { Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { GeminiProvider } from './gemini.provider';
import { LLM_PROVIDER, type LlmProvider } from './llm-provider';
import { UnconfiguredLlmProvider } from './unconfigured-llm.provider';

@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ENV],
      // Tests replace this provider (overrideProvider(LLM_PROVIDER)), so CI never calls Gemini.
      useFactory: (env: Env): LlmProvider =>
        env.GEMINI_API_KEY
          ? new GeminiProvider(new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }), {
              model: env.GEMINI_MODEL,
              timeoutMs: env.IDENTIFY_TIMEOUT_MS,
            })
          : new UnconfiguredLlmProvider(),
    },
  ],
  exports: [LLM_PROVIDER],
})
export class AiModule {}
