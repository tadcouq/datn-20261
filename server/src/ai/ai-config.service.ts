import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { createLlm, type AdapterLimits, type PostJson } from './adapters';
import { KeyCipher } from './key-cipher';
import { isClientRunProvider, type ClientRunProvider, type LlmConfig, type LlmPort } from './llm.types';

export interface ResolvedLlm {
  source: 'USER' | 'SYSTEM';
  config: LlmConfig;
}

/** Decides which provider a user's generation runs on: their own key first, then the system default. */
@Injectable()
export class AiConfigService {
  private readonly keyCipher: KeyCipher | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>
  ) {
    const key = this.config.get('AI_KEY_ENCRYPTION_KEY', { infer: true });
    this.keyCipher = key ? new KeyCipher(key) : null;
  }

  /** Null when no master key is configured: BYOK storage is then disabled. */
  get cipher(): KeyCipher | null {
    return this.keyCipher;
  }

  get limits(): AdapterLimits {
    return {
      timeoutMs: this.config.get('AI_REQUEST_TIMEOUT_MS', { infer: true }),
      maxBytes: this.config.get('AI_MAX_RESPONSE_BYTES', { infer: true }),
      allowPrivateBaseUrl: this.config.get('AI_ALLOW_PRIVATE_BASE_URL', { infer: true })
    };
  }

  systemConfig(): LlmConfig | null {
    const provider = this.config.get('AI_SYSTEM_PROVIDER', { infer: true });
    if (!provider) return null;
    return {
      provider,
      model: provider === 'FAKE' ? 'fake' : this.config.get('AI_SYSTEM_MODEL', { infer: true }),
      apiKey: this.config.get('AI_SYSTEM_API_KEY', { infer: true }),
      baseUrl: this.config.get('AI_SYSTEM_BASE_URL', { infer: true }) || null
    };
  }

  /** The Apple Intelligence choice (on device or Private Cloud Compute) the iPhone runs for this user, if any. */
  async clientRunProvider(ownerId: string): Promise<ClientRunProvider | null> {
    const stored = await this.prisma.userAiProvider.findUnique({ where: { ownerId }, select: { provider: true } });
    return isClientRunProvider(stored?.provider) ? stored.provider : null;
  }

  /** True when the user picked Apple Intelligence: their generations are done by the iPhone, not the worker. */
  async runsOnDevice(ownerId: string): Promise<boolean> {
    return (await this.clientRunProvider(ownerId)) !== null;
  }

  /**
   * Server-side provider for a generation. An Apple Intelligence choice falls back to the system default:
   * jobs created under it never reach the worker, so this only matters for jobs queued before a switch.
   */
  async resolve(ownerId: string): Promise<ResolvedLlm | null> {
    const stored = await this.prisma.userAiProvider.findUnique({ where: { ownerId } });
    if (stored && !isClientRunProvider(stored.provider) && this.keyCipher
      && stored.keyCiphertext && stored.keyIv && stored.keyTag) {
      const apiKey = this.keyCipher.decrypt(
        { ciphertext: stored.keyCiphertext, iv: stored.keyIv, tag: stored.keyTag },
        ownerId
      );
      return {
        source: 'USER',
        config: { provider: stored.provider, model: stored.model, apiKey, baseUrl: stored.baseUrl }
      };
    }
    const system = this.systemConfig();
    return system ? { source: 'SYSTEM', config: system } : null;
  }

  create(config: LlmConfig, post?: PostJson): LlmPort {
    return createLlm(config, this.limits, post);
  }
}
