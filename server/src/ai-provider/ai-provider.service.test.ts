import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import { AiConfigService } from '../ai/ai-config.service';
import { LlmError } from '../ai/llm.types';
import { AiProviderService } from './ai-provider.service';

const masterKey = randomBytes(32).toString('base64');

function harness(options: { masterKey?: string; system?: Record<string, string>; llmError?: Error; gate?: any } = {}) {
  let row: any = null;
  const env: Record<string, unknown> = {
    AI_KEY_ENCRYPTION_KEY: options.masterKey === undefined ? masterKey : options.masterKey,
    AI_SYSTEM_PROVIDER: options.system?.provider,
    AI_SYSTEM_MODEL: options.system?.model ?? '',
    AI_SYSTEM_API_KEY: options.system?.apiKey ?? '',
    AI_SYSTEM_BASE_URL: '',
    AI_REQUEST_TIMEOUT_MS: 1000,
    AI_MAX_RESPONSE_BYTES: 10_000,
    AI_ALLOW_PRIVATE_BASE_URL: false
  };
  const prisma: any = {
    userAiProvider: {
      findUnique: async () => row,
      create: async ({ data }: any) => (row = { ...data, updatedAt: new Date() }),
      update: async ({ data }: any) => (row = { ...row, ...data, updatedAt: new Date() }),
      upsert: async ({ create, update }: any) => (row = row ? { ...row, ...update, updatedAt: new Date() } : { ...create, updatedAt: new Date() }),
      deleteMany: async () => { row = null; return { count: 1 }; }
    }
  };
  const ai = new AiConfigService(prisma, { get: (name: string) => env[name] } as any);
  const used: any[] = [];
  ai.create = ((config: any) => {
    used.push(config);
    return {
      complete: async () => {
        if (options.llmError) throw options.llmError;
        return { text: '{"cards":[{"front":"Q","back":"A","sourceQuote":"q"}]}', usage: { inputTokens: 1, outputTokens: 1 } };
      }
    };
  }) as any;
  const gate = options.gate ?? { isAdmin: () => false, access: async () => ({ offered: false, optedIn: false }), readiness: async () => ({ status: 'disabled' }) };
  return { service: new AiProviderService(prisma, ai, gate), ai, used, row: () => row };
}

describe('AiProviderService', () => {
  it('stores the key encrypted and only exposes the last four characters', async () => {
    const { service, ai, row } = harness();
    const saved = await service.save('owner', { provider: 'ANTHROPIC', model: 'claude-opus-5-5', apiKey: 'sk-ant-abcdef1234' });
    assert.equal(saved.keyLast4, '1234');
    assert.ok(!JSON.stringify(saved).includes('sk-ant'));
    assert.ok(!Buffer.from(row().keyCiphertext).toString('utf8').includes('sk-ant'));
    assert.equal((await ai.resolve('owner'))?.config.apiKey, 'sk-ant-abcdef1234');
    assert.equal((await service.get('owner')).source, 'USER');
  });

  it('keeps the stored key when only the model changes, but demands one for a new provider', async () => {
    const { service, ai } = harness();
    await service.save('owner', { provider: 'OPENAI', model: 'gpt-a', apiKey: 'sk-openai-9999' });
    await service.save('owner', { provider: 'OPENAI', model: 'gpt-b' });
    const resolved = await ai.resolve('owner');
    assert.equal(resolved?.config.model, 'gpt-b');
    assert.equal(resolved?.config.apiKey, 'sk-openai-9999');
    await assert.rejects(
      service.save('owner', { provider: 'GEMINI', model: 'gemini' }),
      (error: any) => error.getResponse().code === 'AI_KEY_REQUIRED'
    );
  });

  it('rejects internal base URLs for OpenAI-compatible providers', async () => {
    const { service } = harness();
    await assert.rejects(
      service.save('owner', { provider: 'OPENAI_COMPATIBLE', model: 'llama', apiKey: 'key-12345678', baseUrl: 'https://192.168.1.3/v1' }),
      (error: any) => error.getResponse().code === 'AI_BASE_URL_UNSAFE'
    );
  });

  it('refuses to store keys without a master key and falls back to the system provider', async () => {
    const { service } = harness({ masterKey: '', system: { provider: 'FAKE' } });
    await assert.rejects(
      service.save('owner', { provider: 'ANTHROPIC', model: 'm', apiKey: 'sk-12345678' }),
      (error: any) => error.getResponse().code === 'AI_KEYS_DISABLED'
    );
    const current = await service.get('owner');
    assert.equal(current.source, 'SYSTEM');
    assert.equal(current.keysEnabled, false);
    assert.equal(current.keyLast4, null);
  });

  it('says whether the server has a system provider even when the user has their own', async () => {
    const withSystem = harness({ system: { provider: 'FAKE' } });
    const saved = await withSystem.service.save('owner', { provider: 'ANTHROPIC', model: 'm', apiKey: 'sk-12345678' });
    assert.equal(saved.systemAvailable, true);
    assert.equal((await withSystem.service.save('owner', { provider: 'APPLE_ON_DEVICE' })).systemAvailable, true);
    const own = await withSystem.service.get('owner');
    assert.equal(own.source, 'USER');
    assert.equal(own.systemAvailable, true);
    assert.equal((await harness().service.get('owner')).systemAvailable, false);
  });

  it('reports NONE when nothing is configured', async () => {
    const { service } = harness();
    assert.equal((await service.get('owner')).source, 'NONE');
    await assert.rejects(service.test('owner', {}), (error: any) => error.getResponse().code === 'AI_PROVIDER_NOT_CONFIGURED');
  });

  it('tests a draft configuration, reusing the stored key for the same provider', async () => {
    const { service, used } = harness();
    await service.save('owner', { provider: 'ANTHROPIC', model: 'claude-opus-5-5', apiKey: 'sk-ant-abcdef1234' });
    const result = await service.test('owner', { provider: 'ANTHROPIC', model: 'claude-sonnet-5-5' });
    assert.equal(result.ok, true);
    assert.equal(result.cardCount, 1);
    assert.equal(used[0].apiKey, 'sk-ant-abcdef1234');
    assert.equal(used[0].model, 'claude-sonnet-5-5');
  });

  it('stores Apple Intelligence without a key, dropping the previous one', async () => {
    const { service, ai, row } = harness({ system: { provider: 'FAKE' } });
    await service.save('owner', { provider: 'ANTHROPIC', model: 'claude-opus-5-5', apiKey: 'sk-ant-abcdef1234' });
    const saved = await service.save('owner', { provider: 'APPLE_ON_DEVICE' });
    assert.equal(saved.provider, 'APPLE_ON_DEVICE');
    assert.equal(saved.model, 'apple-on-device');
    assert.equal(saved.keyLast4, null);
    assert.equal(row().keyCiphertext, null);
    assert.equal(await ai.runsOnDevice('owner'), true);
    // The worker never runs these jobs; anything queued before the switch uses the system default.
    assert.equal((await ai.resolve('owner'))?.source, 'SYSTEM');
    await assert.rejects(service.test('owner', {}), (error: any) => error.getResponse().code === 'AI_PROVIDER_ON_DEVICE');
  });

  it('stores Apple Intelligence on Private Cloud Compute as its own keyless choice', async () => {
    const { service, ai, row } = harness({ system: { provider: 'FAKE' } });
    await service.save('owner', { provider: 'APPLE_ON_DEVICE' });
    const saved = await service.save('owner', { provider: 'APPLE_PCC' });
    assert.equal(saved.provider, 'APPLE_PCC');
    assert.equal(saved.model, 'apple-pcc');
    assert.equal(saved.keyLast4, null);
    assert.equal(row().keyCiphertext, null);
    assert.equal(await ai.runsOnDevice('owner'), true);
    assert.equal(await ai.clientRunProvider('owner'), 'APPLE_PCC');
    await assert.rejects(service.test('owner', {}), (error: any) => error.getResponse().code === 'AI_PROVIDER_ON_DEVICE');
  });

  it('stores a DeepSeek key like any remote provider, without a base URL', async () => {
    const { service, ai } = harness({});
    const saved = await service.save('owner', { provider: 'DEEPSEEK', model: 'deepseek-flash', apiKey: 'sk-deepseek-9876', baseUrl: 'https://10.0.0.5' });
    assert.equal(saved.provider, 'DEEPSEEK');
    assert.equal(saved.keyLast4, '9876');
    assert.equal(saved.baseUrl, null);
    assert.equal(await ai.clientRunProvider('owner'), null);
  });

  it('keeps the Apple choice visible when key storage is disabled', async () => {
    const { service } = harness({ masterKey: '' });
    await service.save('owner', { provider: 'APPLE_ON_DEVICE' });
    const current = await service.get('owner');
    assert.equal(current.source, 'USER');
    assert.equal(current.provider, 'APPLE_ON_DEVICE');
    assert.equal(current.keysEnabled, false);
  });

  describe('Claude Agent (server)', () => {
    let opened = false;
    const gate = (status: string) => ({
      isAdmin: (email: string) => email === 'owner@studysnap.local',
      access: async (user: { email: string }) => ({ offered: user.email === 'owner@studysnap.local' || opened, optedIn: false }),
      readiness: async () => ({ status }) as any
    });
    const owner = { email: 'owner@studysnap.local' };

    it('is refused to members while the host has not opened it, and allowed once it has', async () => {
      const { service } = harness({ gate: gate('ready') });
      await assert.rejects(
        service.save('owner', { provider: 'CLAUDE_AGENT' }, { email: 'someone@example.com' }),
        (error: any) => error.response?.code === 'TUTOR_NOT_OFFERED'
      );
      opened = true;
      assert.equal((await service.save('owner', { provider: 'CLAUDE_AGENT' }, { email: 'someone@example.com' })).provider, 'CLAUDE_AGENT');
      opened = false;
    });

    it('is refused while the server CLI is not ready', async () => {
      const { service } = harness({ gate: gate('not-authenticated') });
      await assert.rejects(
        service.save('owner', { provider: 'CLAUDE_AGENT' }, owner),
        (error: any) => error.response?.code === 'CLAUDE_AGENT_NOT_READY'
      );
    });

    it('is stored keyless with the default model once ready, and stays visible without key storage', async () => {
      const { service, ai, row } = harness({ masterKey: '', system: { provider: 'FAKE' }, gate: gate('ready') });
      const saved = await service.save('owner', { provider: 'CLAUDE_AGENT' }, owner);
      assert.equal(saved.provider, 'CLAUDE_AGENT');
      assert.equal(saved.model, 'sonnet');
      assert.equal(saved.keyLast4, null);
      assert.equal(row().keyCiphertext, null);
      assert.equal((await service.get('owner')).provider, 'CLAUDE_AGENT');
      // Card generation keeps using the system provider.
      assert.equal((await ai.resolve('owner'))?.source, 'SYSTEM');
    });

    it('accepts opus and haiku and rejects other models', async () => {
      const { service } = harness({ gate: gate('ready') });
      assert.equal((await service.save('owner', { provider: 'CLAUDE_AGENT', model: 'opus' }, owner)).model, 'opus');
      await assert.rejects(
        service.save('owner', { provider: 'CLAUDE_AGENT', model: 'gpt-5' }, owner),
        (error: any) => error.response?.code === 'AI_MODEL_INVALID'
      );
    });
  });

  it('returns provider failures as a result instead of an HTTP error', async () => {
    const { service } = harness({ llmError: new LlmError('AI_PROVIDER_AUTH_FAILED', 'API key bị từ chối (401)') });
    const result = await service.test('owner', { provider: 'OPENAI', model: 'gpt', apiKey: 'sk-wrong-0000' });
    assert.equal(result.ok, false);
    assert.equal(result.errorCode, 'AI_PROVIDER_AUTH_FAILED');
  });
});
