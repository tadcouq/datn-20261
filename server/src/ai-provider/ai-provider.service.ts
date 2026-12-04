import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserAiProvider } from '@prisma/client';
import { AiConfigService } from '../ai/ai-config.service';
import { buildCardRequest, parseCardReply } from '../ai/card-prompt';
import { last4 } from '../ai/key-cipher';
import { CLAUDE_AGENT_GATE, type ClaudeAgentGate } from '../ai/claude-cli/claude-agent.module';
import { CLIENT_RUN_PROVIDERS, isClientRunProvider, isServerRunProvider, LlmError, type ClientRunProvider, type LlmConfig } from '../ai/llm.types';
import { assertPublicHost, parseBaseUrl, UnsafeUrlError } from '../ai/url-guard';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { CLAUDE_AGENT_MODELS, type SaveAiProviderDto, type TestAiProviderDto } from './ai-provider.dto';

const TEST_SOURCE = {
  slideText: 'Quang hợp là quá trình thực vật dùng năng lượng ánh sáng để tổng hợp glucose từ CO2 và nước, giải phóng oxy.',
  ocrText: ''
};

@Injectable()
export class AiProviderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiConfigService,
    @Inject(CLAUDE_AGENT_GATE) private readonly claude: ClaudeAgentGate
  ) {}

  async get(ownerId: string) {
    const stored = await this.prisma.userAiProvider.findUnique({ where: { ownerId } });
    const keysEnabled = this.ai.cipher !== null;
    const systemAvailable = this.ai.systemConfig() !== null;
    // Keyless choices (Apple, Claude Agent) stay valid without the master key.
    if (stored && (keysEnabled || isClientRunProvider(stored.provider) || isServerRunProvider(stored.provider))) return { ...this.toResponse(stored), keysEnabled };
    const system = this.ai.systemConfig();
    return {
      source: system ? 'SYSTEM' as const : 'NONE' as const,
      provider: system?.provider ?? null,
      model: system?.model ?? null,
      baseUrl: null,
      keyLast4: null,
      updatedAt: null,
      keysEnabled,
      systemAvailable
    };
  }

  async save(ownerId: string, input: SaveAiProviderDto, actor?: { email: string }) {
    if (isClientRunProvider(input.provider)) return this.saveClientRun(ownerId, input.provider);
    if (isServerRunProvider(input.provider)) return this.saveServerRun(ownerId, input.model, actor?.email);
    const cipher = this.requireCipher();
    const existing = await this.prisma.userAiProvider.findUnique({ where: { ownerId } });
    const apiKey = input.apiKey?.trim();
    if (!apiKey && (!existing || existing.provider !== input.provider)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'AI_KEY_REQUIRED',
        'Cần nhập API key cho provider này.',
        [{ field: 'apiKey', reason: 'required' }]
      );
    }
    const baseUrl = input.provider === 'OPENAI_COMPATIBLE' ? await this.checkBaseUrl(input.baseUrl ?? '') : null;
    const key = apiKey ? cipher.encrypt(apiKey, ownerId) : null;
    const data = {
      provider: input.provider,
      model: input.model!.trim(),
      baseUrl,
      ...(key && apiKey
        ? { keyCiphertext: key.ciphertext, keyIv: key.iv, keyTag: key.tag, keyLast4: last4(apiKey) }
        : {})
    };
    const saved = existing
      ? await this.prisma.userAiProvider.update({ where: { ownerId }, data })
      : await this.prisma.userAiProvider.create({
          data: {
            ownerId,
            ...data,
            keyCiphertext: key!.ciphertext,
            keyIv: key!.iv,
            keyTag: key!.tag,
            keyLast4: last4(apiKey!)
          }
        });
    return { ...this.toResponse(saved), keysEnabled: true };
  }

  /** Apple Intelligence is run by the iPhone: nothing secret to store, any previous key is dropped. */
  private async saveClientRun(ownerId: string, provider: ClientRunProvider) {
    const data = {
      provider,
      model: CLIENT_RUN_PROVIDERS[provider].model,
      baseUrl: null,
      keyCiphertext: null,
      keyIv: null,
      keyTag: null,
      keyLast4: null
    };
    const saved = await this.prisma.userAiProvider.upsert({
      where: { ownerId },
      create: { ownerId, ...data },
      update: data
    });
    return { ...this.toResponse(saved), keysEnabled: this.ai.cipher !== null };
  }

  /** Claude Agent runs on the server's CLI: for the admin or, once the host opens it, any member; only once the CLI answers. */
  private async saveServerRun(ownerId: string, model: string | undefined, email: string | undefined) {
    if (!(await this.claude.access({ id: ownerId, email })).offered) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'TUTOR_NOT_OFFERED', 'Máy chủ này chưa mở Claude Agent cho thành viên.');
    }
    const alias = (model ?? 'sonnet').trim();
    if (!(CLAUDE_AGENT_MODELS as readonly string[]).includes(alias)) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'AI_MODEL_INVALID', 'Claude Agent chỉ nhận sonnet, opus hoặc haiku.', [{ field: 'model', reason: 'invalid' }]);
    }
    const readiness = await this.claude.readiness();
    if (readiness.status !== 'ready') {
      throw new DomainException(HttpStatus.CONFLICT, 'CLAUDE_AGENT_NOT_READY', readiness.message ?? 'Claude Agent trên server chưa sẵn sàng.');
    }
    const data = { provider: 'CLAUDE_AGENT' as const, model: alias, baseUrl: null, keyCiphertext: null, keyIv: null, keyTag: null, keyLast4: null };
    const saved = await this.prisma.userAiProvider.upsert({ where: { ownerId }, create: { ownerId, ...data }, update: data });
    return { ...this.toResponse(saved), keysEnabled: this.ai.cipher !== null };
  }

  async remove(ownerId: string): Promise<void> {
    await this.prisma.userAiProvider.deleteMany({ where: { ownerId } });
  }

  /** One small generation with the card schema; reports the provider's verdict instead of throwing. */
  async test(ownerId: string, input: TestAiProviderDto) {
    const config = await this.testConfig(ownerId, input);
    const startedAt = Date.now();
    try {
      const llm = this.ai.create(config);
      const result = await llm.complete(buildCardRequest(TEST_SOURCE, 4000));
      const cards = parseCardReply(result.text);
      return {
        ok: true,
        provider: config.provider,
        model: config.model,
        latencyMs: Date.now() - startedAt,
        cardCount: cards.length,
        errorCode: null,
        message: null
      };
    } catch (error) {
      const failure = error instanceof LlmError
        ? { errorCode: error.code, message: error.message }
        : error instanceof UnsafeUrlError
          ? { errorCode: 'AI_BASE_URL_UNSAFE', message: error.message }
          : { errorCode: 'AI_PROVIDER_UNAVAILABLE', message: 'Không kiểm tra được provider.' };
      return {
        ok: false,
        provider: config.provider,
        model: config.model,
        latencyMs: Date.now() - startedAt,
        cardCount: 0,
        ...failure
      };
    }
  }

  private async testConfig(ownerId: string, input: TestAiProviderDto): Promise<LlmConfig> {
    if (!input.provider && await this.ai.runsOnDevice(ownerId)) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        'AI_PROVIDER_ON_DEVICE',
        'Apple Intelligence do iPhone chạy; máy chủ không kiểm tra được.'
      );
    }
    if (!input.provider) {
      const resolved = await this.ai.resolve(ownerId);
      if (!resolved) {
        throw new DomainException(HttpStatus.CONFLICT, 'AI_PROVIDER_NOT_CONFIGURED', 'Chưa cấu hình AI provider.');
      }
      return resolved.config;
    }
    let apiKey = input.apiKey?.trim();
    if (!apiKey) {
      const stored = await this.ai.resolve(ownerId);
      if (stored?.source === 'USER' && stored.config.provider === input.provider) apiKey = stored.config.apiKey;
    }
    if (!apiKey) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'AI_KEY_REQUIRED',
        'Cần nhập API key cho provider này.',
        [{ field: 'apiKey', reason: 'required' }]
      );
    }
    const baseUrl = input.provider === 'OPENAI_COMPATIBLE' ? await this.checkBaseUrl(input.baseUrl ?? '') : null;
    return { provider: input.provider, model: input.model!.trim(), apiKey, baseUrl };
  }

  private async checkBaseUrl(raw: string): Promise<string> {
    const allowPrivate = this.ai.limits.allowPrivateBaseUrl;
    try {
      const url = parseBaseUrl(raw, allowPrivate);
      await assertPublicHost(url, allowPrivate);
      return url.toString().replace(/\/+$/, '');
    } catch (error) {
      if (!(error instanceof UnsafeUrlError)) throw error;
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'AI_BASE_URL_UNSAFE',
        error.message,
        [{ field: 'baseUrl', reason: 'unsafe' }]
      );
    }
  }

  private requireCipher() {
    const cipher = this.ai.cipher;
    if (!cipher) {
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'AI_KEYS_DISABLED',
        'Máy chủ chưa bật lưu API key (thiếu AI_KEY_ENCRYPTION_KEY).'
      );
    }
    return cipher;
  }

  private toResponse(stored: UserAiProvider) {
    return {
      source: 'USER' as const,
      provider: stored.provider,
      model: stored.model,
      baseUrl: stored.baseUrl,
      keyLast4: stored.keyLast4,
      updatedAt: stored.updatedAt,
      systemAvailable: this.ai.systemConfig() !== null
    };
  }
}
