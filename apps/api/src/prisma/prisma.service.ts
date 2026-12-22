import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // DB_POOL_MAX caps connections per process: Lambda sets 1 (one request at a time per instance,
    // and the account runs at most a few instances). Unset keeps the pg default for servers and tests.
    const max = Number(process.env.DB_POOL_MAX);
    super({
      adapter: new PrismaPg(
        { connectionString: process.env.DATABASE_URL, ...(Number.isInteger(max) && max > 0 ? { max } : {}) },
        // An idle connection can be dropped while the process is frozen or Neon suspends. pg reports
        // it as a pool 'error' event, which would crash the process if nobody listens.
        { onPoolError: (error) => new Logger(PrismaService.name).error(`Idle database connection failed: ${error.message}`) },
      ),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
