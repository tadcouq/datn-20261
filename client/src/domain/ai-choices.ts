import { appleRuntime } from './ai-provider';

/** How cards get drafted, in the learner's terms: on the iPhone, by the server's AI, or with their own key. */
export type CardAiChoice = 'device' | 'server' | 'key';

export function cardAiChoices(input: {
  config: { source: 'USER' | 'SYSTEM' | 'NONE'; provider: string | null; systemAvailable?: boolean } | null;
  deviceAvailable: boolean;
}): { options: CardAiChoice[]; selected: CardAiChoice | null } {
  const { config } = input;
  const storedDevice = config?.source === 'USER' && appleRuntime(config.provider) !== null;
  const selected: CardAiChoice | null = !config || config.source === 'NONE'
    ? null
    : config.source === 'SYSTEM' ? 'server' : storedDevice ? 'device' : 'key';
  const options: CardAiChoice[] = [];
  // A stored Apple choice stays visible so the learner can see what is in use.
  if (input.deviceAvailable || storedDevice) options.push('device');
  if (config?.systemAvailable) options.push('server');
  options.push('key');
  return { options, selected };
}

/** The server only describes `claudeAgent` to members it opened the agent to. */
export function serverOcrAvailable(runtimes: { claudeAgent?: { status: string } } | null): boolean {
  return runtimes?.claudeAgent?.status === 'ready';
}
