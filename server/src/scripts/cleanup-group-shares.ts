import { ConfigService } from '@nestjs/config';
import { existsSync } from 'node:fs';
import { type Environment, validateEnvironment } from '../config/env';
import { StorageService } from '../storage/storage.service';
import { cleanupGroupShares, GROUP_SHARES_PREFIX } from './group-shares';

// Built by hand rather than through Nest DI so it also runs under tsx (no decorator metadata).
// Reads `.env` like the API does; real environment variables win.
async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const config = new ConfigService<Environment, true>(validateEnvironment(process.env));
  const removed = await cleanupGroupShares(new StorageService(config));
  console.log(`Removed ${removed} object(s) under ${GROUP_SHARES_PREFIX}`);
}

main().catch((error: unknown) => {
  console.error('Group share cleanup failed', error);
  process.exitCode = 1;
});
