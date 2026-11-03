import assert from 'node:assert/strict';
import { it } from 'node:test';
import { aiErrorMessage, appleRuntime, buildAiProviderDraft, describeActiveProvider, isProviderSetupError, providerOption } from './ai-provider';

const none = { source: 'NONE' as const, provider: null };
const storedAnthropic = { source: 'USER' as const, provider: 'ANTHROPIC' };

it('requires a key unless the stored one belongs to the same provider', () => {
  const form = { provider: 'ANTHROPIC' as const, model: 'claude-opus-5-5', apiKey: '', baseUrl: '' };
  assert.deepEqual(buildAiProviderDraft(form, none), { ok: false, field: 'apiKey', message: 'Cần nhập API key cho provider này.' });
  assert.deepEqual(buildAiProviderDraft(form, storedAnthropic), { ok: true, draft: { provider: 'ANTHROPIC', model: 'claude-opus-5-5' } });
  const switched = buildAiProviderDraft({ ...form, provider: 'GEMINI', model: 'gemini-x' }, storedAnthropic);
  assert.equal(switched.ok, false);
});

it('trims input and sends a base URL only for OpenAI-compatible providers', () => {
  const draft = buildAiProviderDraft({ provider: 'OPENAI', model: ' gpt ', apiKey: ' sk-12345678 ', baseUrl: 'https://x' }, none);
  assert.deepEqual(draft, { ok: true, draft: { provider: 'OPENAI', model: 'gpt', apiKey: 'sk-12345678' } });
  const compatible = { provider: 'OPENAI_COMPATIBLE' as const, model: 'llama', apiKey: 'key-12345678', baseUrl: 'http://10.0.0.1/v1' };
  assert.equal(buildAiProviderDraft(compatible, none).ok, false);
  const ok = buildAiProviderDraft({ ...compatible, baseUrl: 'https://api.example.com/v1' }, none);
  assert.deepEqual(ok.ok && ok.draft.baseUrl, 'https://api.example.com/v1');
});

it('rejects missing models and short keys', () => {
  assert.equal(buildAiProviderDraft({ provider: 'OPENAI', model: ' ', apiKey: 'sk-12345678', baseUrl: '' }, none).ok, false);
  const short = buildAiProviderDraft({ provider: 'OPENAI', model: 'gpt', apiKey: 'short', baseUrl: '' }, none);
  assert.equal(!short.ok && short.field, 'apiKey');
});

it('maps error codes to messages and flags setup problems', () => {
  assert.match(aiErrorMessage('AI_PROVIDER_AUTH_FAILED'), /API key/);
  assert.equal(aiErrorMessage('SOMETHING_NEW'), 'Không tạo được thẻ. Thử lại sau.');
  assert.equal(isProviderSetupError('AI_PROVIDER_NOT_CONFIGURED'), true);
  assert.equal(isProviderSetupError('AI_PROVIDER_RATE_LIMITED'), false);
});

it('describes the provider that will create the next cards', () => {
  assert.equal(describeActiveProvider(null), null);
  assert.equal(describeActiveProvider({ source: 'NONE', provider: null, model: null }), null);
  assert.deepEqual(describeActiveProvider({ source: 'USER', provider: 'GEMINI', model: 'gemini-x' }), { name: 'Google Gemini', model: 'gemini-x', source: 'USER', onDevice: false });
  assert.deepEqual(describeActiveProvider({ source: 'SYSTEM', provider: 'FAKE', model: 'fake' }), { name: 'Giả lập (dev)', model: 'fake', source: 'SYSTEM', onDevice: false });
  assert.deepEqual(describeActiveProvider({ source: 'USER', provider: 'APPLE_ON_DEVICE', model: 'apple-on-device' }), { name: 'Apple Intelligence', model: 'trên máy', source: 'USER', onDevice: true });
});

it('sends only the provider for Apple Intelligence, which needs no key or model', () => {
  const form = { provider: 'APPLE_ON_DEVICE' as const, model: '', apiKey: '', baseUrl: '' };
  assert.deepEqual(buildAiProviderDraft(form, none), { ok: true, draft: { provider: 'APPLE_ON_DEVICE' } });
  assert.equal(aiErrorMessage('APPLE_AI_UNAVAILABLE').includes('Apple Intelligence'), true);
  assert.equal(isProviderSetupError('APPLE_AI_UNAVAILABLE'), true);
});

it('offers DeepSeek with a default model and its key page, without a base URL', () => {
  const option = providerOption('DEEPSEEK');
  assert.equal(option?.defaultModel, 'deepseek-flash');
  assert.equal(option?.needsBaseUrl, false);
  assert.match(option?.keyUrl ?? '', /platform\.deepseek\.com/);
  const draft = buildAiProviderDraft({ provider: 'DEEPSEEK', model: 'deepseek-flash', apiKey: 'sk-deepseek-1', baseUrl: 'https://x' }, none);
  assert.deepEqual(draft, { ok: true, draft: { provider: 'DEEPSEEK', model: 'deepseek-flash', apiKey: 'sk-deepseek-1' } });
  assert.deepEqual(describeActiveProvider({ source: 'USER', provider: 'DEEPSEEK', model: 'deepseek-flash' }), { name: 'DeepSeek', model: 'deepseek-flash', source: 'USER', onDevice: false });
});

it('treats Private Cloud Compute as a separate keyless Apple choice', () => {
  const form = { provider: 'APPLE_PCC' as const, model: '', apiKey: '', baseUrl: '' };
  assert.deepEqual(buildAiProviderDraft(form, none), { ok: true, draft: { provider: 'APPLE_PCC' } });
  assert.equal(providerOption('APPLE_PCC'), null);
  assert.equal(appleRuntime('APPLE_PCC'), 'PCC');
  assert.equal(appleRuntime('APPLE_ON_DEVICE'), 'ON_DEVICE');
  assert.equal(appleRuntime('DEEPSEEK'), null);
  assert.deepEqual(describeActiveProvider({ source: 'USER', provider: 'APPLE_PCC', model: 'apple-pcc' }), { name: 'Apple Intelligence', model: 'Private Cloud', source: 'USER', onDevice: true });
  assert.match(aiErrorMessage('APPLE_PCC_QUOTA'), /hạn mức/);
  assert.match(aiErrorMessage('APPLE_PCC_UNAVAILABLE'), /Private Cloud Compute/);
  assert.equal(isProviderSetupError('APPLE_PCC_QUOTA'), false);
});
