import { Global, Module } from '@nestjs/common';
import { ENV, loadEnv } from './env';

// Parsed once when the app is created, so a bad value fails at startup, not on first use.
@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class EnvModule {}
