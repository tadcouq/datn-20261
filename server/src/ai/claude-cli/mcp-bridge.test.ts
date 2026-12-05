import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startMcpBridge, type BridgeTool } from './mcp-bridge';

const echo: BridgeTool = {
  name: 'echo',
  description: 'Echo the text',
  inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false },
  handle: async (args) => ({ text: `echo:${(args as { text: string }).text}` })
};

async function connect(url: string, token: string) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}

const textOf = (result: any) => result.content[0].text as string;

describe('MCP bridge', () => {
  it('lists the registered tools and runs them for a client with the token', async () => {
    const bridge = await startMcpBridge([echo]);
    try {
      assert.match(bridge.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
      assert.match(bridge.token, /^[0-9a-f]{64}$/);
      const client = await connect(bridge.url, bridge.token);
      const tools = await client.listTools();
      assert.deepEqual(tools.tools.map((t) => t.name), ['echo']);
      assert.equal(textOf(await client.callTool({ name: 'echo', arguments: { text: 'hi' } })), 'echo:hi');
      await client.close();
    } finally {
      await bridge.close();
    }
  });

  it('keeps a call open until a slow handler resolves', async () => {
    let release!: () => void;
    const waited = new Promise<void>((resolve) => (release = resolve));
    const slow: BridgeTool = { ...echo, name: 'wait', handle: async () => { await waited; return { text: 'done' }; } };
    const bridge = await startMcpBridge([slow]);
    try {
      const client = await connect(bridge.url, bridge.token);
      const call = client.callTool({ name: 'wait', arguments: { text: 'x' } });
      setTimeout(release, 100);
      assert.equal(textOf(await call), 'done');
      await client.close();
    } finally {
      await bridge.close();
    }
  });

  it('turns a throwing handler into an error result', async () => {
    const broken: BridgeTool = { ...echo, name: 'broken', handle: async () => { throw new Error('sai pha'); } };
    const bridge = await startMcpBridge([broken]);
    try {
      const client = await connect(bridge.url, bridge.token);
      const result: any = await client.callTool({ name: 'broken', arguments: { text: 'x' } });
      assert.equal(result.isError, true);
      assert.equal(textOf(result), 'sai pha');
      await client.close();
    } finally {
      await bridge.close();
    }
  });

  it('rejects a client with the wrong token', async () => {
    const bridge = await startMcpBridge([echo]);
    try {
      await assert.rejects(connect(bridge.url, 'f'.repeat(64)));
      const response = await fetch(bridge.url, { method: 'POST', body: '{}' });
      assert.equal(response.status, 401);
    } finally {
      await bridge.close();
    }
  });

  it('stops listening after close', async () => {
    const bridge = await startMcpBridge([echo]);
    await bridge.close();
    await assert.rejects(fetch(bridge.url, { method: 'POST', headers: { Authorization: `Bearer ${bridge.token}` }, body: '{}' }));
  });
});
