import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { MCP_SERVER_NAME } from './args';

export interface BridgeTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handle(args: unknown, meta: { toolUseId: string | null }): Promise<{ text: string; isError?: boolean }>;
}

export interface McpBridge {
  url: string;
  token: string;
  close(): Promise<void>;
}

const TOOL_USE_META_KEY = 'claudecode/toolUseId';

/**
 * Serves the tutor tools to one `claude` child over MCP streamable HTTP on loopback. Stateless:
 * each HTTP request gets its own MCP Server + transport, so a CLI reconnect never hits
 * "already initialized". A tool call stays open while its handler waits (e.g. for the learner).
 */
export async function startMcpBridge(tools: BridgeTool[]): Promise<McpBridge> {
  const token = randomBytes(32).toString('hex');
  const expected = Buffer.from(`Bearer ${token}`);
  const byName = new Map(tools.map((tool) => [tool.name, tool]));

  const buildServer = () => {
    const server = new Server({ name: MCP_SERVER_NAME, version: '1.0.0' }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: tools.map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema as never }))
    }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const tool = byName.get(request.params.name);
      if (!tool) return { isError: true, content: [{ type: 'text', text: `Không có công cụ ${request.params.name}.` }] };
      const meta = request.params._meta as Record<string, unknown> | undefined;
      const toolUseId = typeof meta?.[TOOL_USE_META_KEY] === 'string' ? (meta[TOOL_USE_META_KEY] as string) : null;
      try {
        const result = await tool.handle(request.params.arguments ?? {}, { toolUseId });
        return { isError: result.isError === true, content: [{ type: 'text', text: result.text }] };
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
      }
    });
    return server;
  };

  const authorized = (req: IncomingMessage) => {
    const header = Buffer.from(req.headers.authorization ?? '');
    return header.length === expected.length && timingSafeEqual(header, expected);
  };

  const http = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (!authorized(req)) {
      res.writeHead(401).end();
      return;
    }
    if (req.url !== '/mcp') {
      res.writeHead(404).end();
      return;
    }
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    server.connect(transport)
      .then(() => transport.handleRequest(req, res))
      .catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
  });

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(0, '127.0.0.1', () => resolve());
  });
  const { port } = http.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/mcp`,
    token,
    close: () => new Promise<void>((resolve) => {
      http.closeAllConnections();
      http.close(() => resolve());
    })
  };
}
