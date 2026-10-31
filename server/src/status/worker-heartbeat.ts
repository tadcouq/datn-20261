import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Redis } from 'ioredis';

const run = promisify(execFile);

export const HEARTBEAT_PREFIX = 'studysnap:worker-heartbeat:';
export const HEARTBEAT_TTL_SECONDS = 60;
export const HEARTBEAT_INTERVAL_MS = 20_000;

export type ToolProbe = { name: string; bin: string; ok: boolean; version?: string; error?: string };

export type WorkerHeartbeat = {
  id: string;
  hostname: string;
  pid: number;
  startedAt: string;
  updatedAt: string;
  concurrency: number;
  tools: ToolProbe[];
};

/** Flags that print a version without side effects for each deck-ingest tool. */
export function deckToolCommands(bins: { libreoffice: string; pdfinfo: string; pdftoppm: string; pdftotext: string }) {
  return [
    { name: 'libreoffice', bin: bins.libreoffice, args: ['--version'] },
    { name: 'pdfinfo', bin: bins.pdfinfo, args: ['-v'] },
    { name: 'pdftoppm', bin: bins.pdftoppm, args: ['-v'] },
    { name: 'pdftotext', bin: bins.pdftotext, args: ['-v'] }
  ];
}

/** Poppler prints its version on stderr, LibreOffice on stdout; keep the first non-empty line. */
export function firstLine(...outputs: string[]): string | undefined {
  for (const output of outputs) {
    const line = output.split('\n').map((value) => value.trim()).find(Boolean);
    if (line) return line.slice(0, 200);
  }
  return undefined;
}

export async function probeTools(
  commands: { name: string; bin: string; args: string[] }[],
  timeoutMs = 30_000
): Promise<ToolProbe[]> {
  return Promise.all(commands.map(async ({ name, bin, args }) => {
    try {
      const { stdout, stderr } = await run(bin, args, { timeout: timeoutMs });
      return { name, bin, ok: true, version: firstLine(stdout, stderr) };
    } catch (error) {
      const failure = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
      // Some poppler builds exit non-zero for -v while still printing the version.
      const version = firstLine(failure.stdout ?? '', failure.stderr ?? '');
      if (failure.code !== 'ENOENT' && version && /version/i.test(version)) return { name, bin, ok: true, version };
      return { name, bin, ok: false, error: failure.code === 'ENOENT' ? 'not installed' : (failure.message ?? 'failed').slice(0, 200) };
    }
  }));
}

/** Publishes the heartbeat now and on an interval; the returned function stops and removes it. */
export function startHeartbeat(
  redis: Pick<Redis, 'set' | 'del'>,
  build: () => WorkerHeartbeat,
  intervalMs = HEARTBEAT_INTERVAL_MS
): () => Promise<void> {
  const key = `${HEARTBEAT_PREFIX}${build().id}`;
  const beat = () => redis
    .set(key, JSON.stringify(build()), 'EX', HEARTBEAT_TTL_SECONDS)
    .catch((error: unknown) => console.error('Worker heartbeat failed', error));
  void beat();
  const timer = setInterval(() => void beat(), intervalMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await redis.del(key).catch(() => undefined);
  };
}

export function parseHeartbeat(raw: string | null): WorkerHeartbeat | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<WorkerHeartbeat>;
    if (typeof value.id !== 'string' || typeof value.updatedAt !== 'string' || !Array.isArray(value.tools)) return null;
    return value as WorkerHeartbeat;
  } catch {
    return null;
  }
}

export async function readHeartbeats(redis: Pick<Redis, 'scan' | 'mget'>): Promise<WorkerHeartbeat[]> {
  const keys: string[] = [];
  let cursor = '0';
  do {
    const [next, batch] = await redis.scan(cursor, 'MATCH', `${HEARTBEAT_PREFIX}*`, 'COUNT', 100);
    cursor = next;
    keys.push(...batch);
  } while (cursor !== '0' && keys.length < 100);
  if (keys.length === 0) return [];
  const values = await redis.mget(...keys);
  return values
    .map(parseHeartbeat)
    .filter((value): value is WorkerHeartbeat => value !== null)
    .sort((a, b) => a.hostname.localeCompare(b.hostname));
}
