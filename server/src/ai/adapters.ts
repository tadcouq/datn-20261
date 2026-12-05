import { postJson, type HttpOptions } from './http';
import { LlmError, type LlmConfig, type LlmPort, type LlmRequest, type LlmResult } from './llm.types';
import { parseBaseUrl } from './url-guard';

export type PostJson = (url: string, headers: Record<string, string>, body: unknown) => Promise<unknown>;

export interface AdapterLimits {
  timeoutMs: number;
  maxBytes: number;
  allowPrivateBaseUrl: boolean;
}

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2026-10-21';
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';

type Json = Record<string, any>;

function asObject(value: unknown): Json {
  if (!value || typeof value !== 'object') throw new LlmError('AI_PROVIDER_UNAVAILABLE', 'Phản hồi của provider sai định dạng.');
  return value as Json;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Anthropic Messages API; structured outputs constrain the reply to the schema. */
export class AnthropicAdapter implements LlmPort {
  constructor(private readonly config: LlmConfig, private readonly post: PostJson) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const body = asObject(await this.post(ANTHROPIC_URL, {
      'x-api-key': this.config.apiKey,
      'anthropic-version': ANTHROPIC_VERSION
    }, {
      model: this.config.model,
      max_tokens: request.maxOutputTokens,
      system: request.system,
      messages: [{ role: 'user', content: request.user }],
      output_config: { format: { type: 'json_schema', schema: request.schema } }
    }));
    if (body.stop_reason === 'refusal') throw new LlmError('AI_PROVIDER_REFUSED', 'Model từ chối tạo nội dung.');
    if (body.stop_reason === 'max_tokens') throw new LlmError('AI_OUTPUT_TRUNCATED', 'Model dừng vì hết giới hạn token.');
    const text = (Array.isArray(body.content) ? body.content : [])
      .filter((block: Json) => block?.type === 'text' && typeof block.text === 'string')
      .map((block: Json) => block.text as string)
      .join('');
    return { text, usage: { inputTokens: count(body.usage?.input_tokens), outputTokens: count(body.usage?.output_tokens) } };
  }
}

/**
 * OpenAI Chat Completions. `compatible` serves custom OpenAI-compatible hosts and `deepseek` the
 * DeepSeek API: both use JSON mode with the schema in the prompt; DeepSeek also turns off its
 * default thinking mode, which only adds latency and cost for short cards.
 */
export type OpenAiMode = 'openai' | 'compatible' | 'deepseek';

export class OpenAiAdapter implements LlmPort {
  constructor(
    private readonly config: LlmConfig,
    private readonly post: PostJson,
    private readonly mode: OpenAiMode
  ) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const url = this.mode === 'compatible'
      ? `${String(this.config.baseUrl ?? '').replace(/\/+$/, '')}/chat/completions`
      : this.mode === 'deepseek' ? DEEPSEEK_URL : OPENAI_URL;
    const body = asObject(await this.post(url, { authorization: `Bearer ${this.config.apiKey}` }, {
      model: this.config.model,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user }
      ],
      ...(this.mode === 'openai'
        ? {
            max_completion_tokens: request.maxOutputTokens,
            response_format: {
              type: 'json_schema',
              json_schema: { name: request.schemaName, strict: true, schema: request.schema }
            }
          }
        : { max_tokens: request.maxOutputTokens, response_format: { type: 'json_object' } }),
      ...(this.mode === 'deepseek' ? { thinking: { type: 'disabled' } } : {})
    }));
    const choice = Array.isArray(body.choices) ? asObject(body.choices[0]) : asObject(undefined);
    if (choice.message?.refusal) throw new LlmError('AI_PROVIDER_REFUSED', 'Model từ chối tạo nội dung.');
    if (choice.finish_reason === 'length') throw new LlmError('AI_OUTPUT_TRUNCATED', 'Model dừng vì hết giới hạn token.');
    if (choice.finish_reason === 'content_filter') throw new LlmError('AI_PROVIDER_REFUSED', 'Nội dung bị bộ lọc của provider chặn.');
    const text = typeof choice.message?.content === 'string' ? choice.message.content : '';
    return { text, usage: { inputTokens: count(body.usage?.prompt_tokens), outputTokens: count(body.usage?.completion_tokens) } };
  }
}

/** Gemini generateContent with a JSON response schema. */
export class GeminiAdapter implements LlmPort {
  constructor(private readonly config: LlmConfig, private readonly post: PostJson) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const url = `${GEMINI_URL}/${encodeURIComponent(this.config.model)}:generateContent`;
    let raw: unknown;
    try {
      raw = await this.post(url, { 'x-goog-api-key': this.config.apiKey }, {
        systemInstruction: { parts: [{ text: request.system }] },
        contents: [{ role: 'user', parts: [{ text: request.user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: request.schema,
          maxOutputTokens: request.maxOutputTokens
        }
      });
    } catch (error) {
      // Gemini answers 400 (not 401) for an invalid key.
      if (error instanceof LlmError && error.code === 'AI_PROVIDER_BAD_REQUEST' && /api.?key/i.test(error.message)) {
        throw new LlmError('AI_PROVIDER_AUTH_FAILED', error.message);
      }
      throw error;
    }
    const body = asObject(raw);
    if (body.promptFeedback?.blockReason) throw new LlmError('AI_PROVIDER_REFUSED', 'Nội dung bị bộ lọc của provider chặn.');
    const candidate = Array.isArray(body.candidates) ? asObject(body.candidates[0]) : asObject(undefined);
    if (candidate.finishReason === 'MAX_TOKENS') throw new LlmError('AI_OUTPUT_TRUNCATED', 'Model dừng vì hết giới hạn token.');
    if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION'].includes(candidate.finishReason)) {
      throw new LlmError('AI_PROVIDER_REFUSED', 'Nội dung bị bộ lọc của provider chặn.');
    }
    const text = (Array.isArray(candidate.content?.parts) ? candidate.content.parts : [])
      .filter((part: Json) => typeof part?.text === 'string' && !part.thought)
      .map((part: Json) => part.text as string)
      .join('');
    return {
      text,
      usage: { inputTokens: count(body.usageMetadata?.promptTokenCount), outputTokens: count(body.usageMetadata?.candidatesTokenCount) }
    };
  }
}

/**
 * Offline stand-in for development and UAT on the simulator: turns sentences
 * of the source text into cards without any network call. Never used in production.
 */
export class FakeAdapter implements LlmPort {
  async complete(request: LlmRequest): Promise<LlmResult> {
    const source = [...request.user.matchAll(/<(slide_text|ocr_text)>([\s\S]*?)<\/\1>/g)]
      .map((match) => match[2]!.trim())
      .join('\n');
    const sentences = source
      .split(/(?<=[.!?;:])\s+|\n+/)
      .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
      .filter((sentence) => sentence.split(' ').length >= 4)
      .slice(0, 2);
    const cards = sentences.map((sentence) => {
      const words = sentence.split(' ');
      return {
        front: `Nội dung: "${words.slice(0, 6).join(' ')}${words.length > 6 ? '…' : ''}" nói gì?`,
        back: sentence,
        sourceQuote: sentence
      };
    });
    return { text: JSON.stringify({ cards }), usage: { inputTokens: 0, outputTokens: 0 } };
  }
}

export function createLlm(config: LlmConfig, limits: AdapterLimits, post?: PostJson): LlmPort {
  const guard = config.provider === 'OPENAI_COMPATIBLE';
  const httpOptions: HttpOptions = {
    timeoutMs: limits.timeoutMs,
    maxBytes: limits.maxBytes,
    guardAddresses: guard && !limits.allowPrivateBaseUrl,
    secrets: [config.apiKey]
  };
  const send: PostJson = post ?? ((url, headers, body) => postJson(url, headers, body, httpOptions));
  switch (config.provider) {
    case 'ANTHROPIC':
      return new AnthropicAdapter(config, send);
    case 'OPENAI':
      return new OpenAiAdapter(config, send, 'openai');
    case 'OPENAI_COMPATIBLE':
      parseBaseUrl(config.baseUrl ?? '', limits.allowPrivateBaseUrl);
      return new OpenAiAdapter(config, send, 'compatible');
    case 'DEEPSEEK':
      return new OpenAiAdapter(config, send, 'deepseek');
    case 'GEMINI':
      return new GeminiAdapter(config, send);
    case 'FAKE':
      return new FakeAdapter();
    case 'CLAUDE_AGENT':
      throw new LlmError('AI_PROVIDER_BAD_REQUEST', 'Claude Agent chỉ dùng cho gia sư.');
  }
}
