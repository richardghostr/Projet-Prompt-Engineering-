import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect, makeResponse, type ChainReader, type ErrorLogger } from './inspector.ts';
import { loadNetworks, toPublic, type NetworkConfig, type NetworkId } from './networks.ts';
import { createRateLimiter, DEFAULT_LIMITS, loadLimits, type Limits } from './rate-limit.ts';
import { createReaders } from './rpc.ts';
import type { InspectResponse } from './types.ts';
import { validateInspectRequest } from './validation.ts';

const MAX_BODY_BYTES = 4 * 1024;
const FRONTEND_DIR = new URL('../../frontend/', import.meta.url);

const MOCK_STATES = [
  'confirmed_success', 'confirmed_failure', 'pending', 'receipt_unavailable',
  'unknown', 'lookup_failed', 'invalid_input',
] as const;

// Fixed list of static files: no path built from the URL, so no path traversal.
// "/" and "/inspector" are two views of the same page (switched in app.js).
// The mocks are sample responses used by /inspector?mock=<state>.
const STATIC_FILES: Record<string, { file: string; type: string }> = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/inspector': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/style.css': { file: 'style.css', type: 'text/css; charset=utf-8' },
  '/favicon.svg': { file: 'favicon.svg', type: 'image/svg+xml' },
  ...Object.fromEntries(MOCK_STATES.map((state) => [
    `/mocks/${state}.json`,
    { file: `mocks/${state}.json`, type: 'application/json; charset=utf-8' },
  ])),
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'",
  'Referrer-Policy': 'no-referrer',
};

export interface AppDeps {
  networks: Map<NetworkId, NetworkConfig>;
  readers: Map<NetworkId, ChainReader>;
  log?: ErrorLogger;
  /** Request limits for POST /api/inspect (defaults: DEFAULT_LIMITS). */
  limits?: Partial<Limits>;
  /** Clock, replaceable in tests. */
  now?: () => number;
}

class BadRequest extends Error {}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function statusFor(result: InspectResponse): number {
  if (result.state === 'invalid_input') return 400;
  if (result.state === 'lookup_failed') return 503;
  return 200;
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  // Requiring JSON also means a plain HTML form on another site cannot post here.
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new BadRequest('The request must be sent as application/json.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new BadRequest('The request body is too large.');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BadRequest('The request body is not valid JSON.');
  }
}

async function handleInspect(req: IncomingMessage, res: ServerResponse, deps: AppDeps): Promise<void> {
  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    const message = error instanceof BadRequest ? error.message : 'The request could not be read.';
    sendJson(res, 400, makeResponse('invalid_input', message));
    return;
  }

  // Validation happens before any RPC call.
  const validation = validateInspectRequest(body, deps.networks);
  if (!validation.ok) {
    const network = validation.network ? toPublic(validation.network) : null;
    sendJson(res, 400, makeResponse('invalid_input', validation.message, { network }));
    return;
  }

  const reader = deps.readers.get(validation.network.id);
  if (!reader) {
    sendJson(res, 503, makeResponse('lookup_failed', 'This network is not available on the server.'));
    return;
  }

  const result = await inspect(reader, toPublic(validation.network), validation.hash, deps.log);
  sendJson(res, statusFor(result), result);
}

export function createApp(deps: AppDeps): Server {
  const limits: Limits = { ...DEFAULT_LIMITS, ...deps.limits };
  const rateLimiter = createRateLimiter(limits, deps.now);
  let runningInspections = 0;

  // Checked before the body is even read: a refused request costs no RPC call.
  const admitInspection = (req: IncomingMessage, res: ServerResponse): boolean => {
    // The socket address is used on purpose: X-Forwarded-For can be forged by the
    // client. Behind a trusted reverse proxy, the proxy should apply the limit.
    const decision = rateLimiter.check(req.socket.remoteAddress ?? 'unknown');
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      sendJson(res, 429, makeResponse('lookup_failed',
        `Too many requests from this client. Wait ${decision.retryAfterSeconds} s, then retry.`));
      return false;
    }
    if (runningInspections >= limits.maxConcurrent) {
      res.setHeader('Retry-After', '1');
      sendJson(res, 503, makeResponse('lookup_failed', 'The inspector is busy. Retry in a moment.'));
      return false;
    }
    return true;
  };

  return createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;

      if (req.method === 'GET' && STATIC_FILES[path]) {
        const { file, type } = STATIC_FILES[path];
        const content = await readFile(new URL(file, FRONTEND_DIR));
        res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': type });
        res.end(content);
        return;
      }

      if (req.method === 'GET' && path === '/api/networks') {
        sendJson(res, 200, [...deps.networks.values()].map(toPublic));
        return;
      }

      if (path === '/api/inspect') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          sendJson(res, 405, { error: 'Use POST /api/inspect.' });
          return;
        }
        if (!admitInspection(req, res)) return;
        runningInspections += 1;
        try {
          await handleInspect(req, res, deps);
        } finally {
          runningInspections -= 1;
        }
        return;
      }

      sendJson(res, 404, { error: 'Unknown route.' });
    } catch (error) {
      deps.log?.('server', error);
      if (!res.headersSent) sendJson(res, 500, { error: 'Internal error.' });
      else res.end();
    }
  });
}

// Server-side log: error class only, so the RPC URL never ends up in the console either.
const logErrorName: ErrorLogger = (step, error) => {
  const name = error instanceof Error ? error.name : typeof error;
  console.error(`[inspector] ${step} failed: ${name}`);
};

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const networks = loadNetworks();
  const port = Number(process.env.PORT ?? 3001);
  const limits = loadLimits();
  createApp({ networks, readers: createReaders(networks), log: logErrorName, limits }).listen(port, '127.0.0.1', () => {
    const list = [...networks.values()].map((n) => `${n.id} (${n.chainId})`).join(', ');
    console.log(`DeFi Transaction Inspector on http://127.0.0.1:${port} — networks: ${list}`);
  });
}
