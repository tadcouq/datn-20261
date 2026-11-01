import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { postJson } from './http';

let server: Server;
let base: string;
const options = { timeoutMs: 2000, maxBytes: 1000, guardAddresses: false, secrets: ['sk-secret-key'] };

before(async () => {
  server = createServer((request, response) => {
    if (request.url === '/ok') {
      response.setHeader('content-type', 'application/json');
      return response.end('{"hello":"world"}');
    }
    if (request.url === '/redirect') {
      response.statusCode = 307;
      response.setHeader('location', 'http://169.254.169.254/');
      return response.end();
    }
    if (request.url === '/big') return response.end('x'.repeat(5000));
    if (request.url === '/echo-key') {
      response.statusCode = 401;
      return response.end(JSON.stringify({ error: { message: `Incorrect API key provided: ${request.headers.authorization}` } }));
    }
    response.statusCode = 404;
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('postJson', () => {
  it('returns the parsed JSON body', async () => {
    assert.deepEqual(await postJson(`${base}/ok`, {}, {}, options), { hello: 'world' });
  });

  it('refuses to follow redirects', async () => {
    await assert.rejects(postJson(`${base}/redirect`, {}, {}, options), (error: any) => /chuyển hướng/.test(error.message));
  });

  it('caps the response size', async () => {
    await assert.rejects(postJson(`${base}/big`, {}, {}, options), (error: any) => /quá lớn/.test(error.message));
  });

  it('never echoes the API key in error messages', async () => {
    await assert.rejects(
      postJson(`${base}/echo-key`, { authorization: 'Bearer sk-secret-key' }, {}, options),
      (error: any) => error.code === 'AI_PROVIDER_AUTH_FAILED' && !error.message.includes('sk-secret-key') && error.message.includes('***')
    );
  });

  it('blocks hosts resolving to internal addresses at connect time', async () => {
    const port = (server.address() as AddressInfo).port;
    await assert.rejects(
      postJson(`http://localhost:${port}/ok`, {}, {}, { ...options, guardAddresses: true }),
      (error: any) => error.code === 'AI_BASE_URL_UNSAFE'
    );
  });
});
