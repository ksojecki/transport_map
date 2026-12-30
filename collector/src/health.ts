import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export interface SourceStatus {
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
}

export class SourceHealthTracker {
  private readonly sources = new Map<string, SourceStatus>();

  recordSuccess(sourceKey: string, at: Date = new Date()): void {
    const existing = this.sources.get(sourceKey);
    this.sources.set(sourceKey, {
      lastSuccessAt: at.toISOString(),
      lastErrorAt: existing?.lastErrorAt ?? null,
      lastError: null,
    });
  }

  recordError(sourceKey: string, errorMessage: string, at: Date = new Date()): void {
    const existing = this.sources.get(sourceKey);
    this.sources.set(sourceKey, {
      lastSuccessAt: existing?.lastSuccessAt ?? null,
      lastErrorAt: at.toISOString(),
      lastError: errorMessage,
    });
  }

  snapshot(): Record<string, SourceStatus> {
    return Object.fromEntries(this.sources.entries());
  }
}

export interface HealthServerOptions {
  readonly host: string;
  readonly port: number;
  readonly checkDatabase: () => Promise<boolean>;
  readonly tracker: SourceHealthTracker;
}

async function handleHealthRequest(
  res: ServerResponse,
  checkDatabase: () => Promise<boolean>,
  tracker: SourceHealthTracker,
): Promise<void> {
  const dbReady = await checkDatabase();
  const statusCode = dbReady ? 200 : 503;
  const body = JSON.stringify({
    status: dbReady ? 'ok' : 'degraded',
    database: dbReady ? 'ready' : 'unavailable',
    sources: tracker.snapshot(),
  });
  res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function createRequestListener(
  checkDatabase: () => Promise<boolean>,
  tracker: SourceHealthTracker,
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0];
    if (req.method === 'GET' && urlPath === '/health') {
      void handleHealthRequest(res, checkDatabase, tracker);
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  };
}

export function createHealthServer(options: HealthServerOptions): Server {
  return createServer(createRequestListener(options.checkDatabase, options.tracker));
}
