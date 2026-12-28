import { IncomingMessage, ServerResponse } from 'http';

export type Req = IncomingMessage & { body?: any };
export type Res = ServerResponse;

export function json(res: Res, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body);
}

export async function handleError(res: Res, error: unknown) {
  console.error(error);
  const message = error instanceof Error ? error.message : 'Internal server error';
  const status = message === 'Unauthenticated' ? 401 : message === 'Forbidden' ? 403 : 500;
  json(res, status, { error: message });
}

export function requireMethod(req: Req, allowed: string[]) {
  if (!allowed.includes(req.method!)) {
    throw new Error(`Method ${req.method} not allowed`);
  }
}

export function getBody<T = any>(req: Req): Promise<T> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return Promise.resolve(JSON.parse(req.body) as T);
      } catch {
        return Promise.reject(new Error('Invalid JSON body'));
      }
    }
    return Promise.resolve(req.body as T);
  }
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk: Buffer | string) => (data += chunk.toString()));
    req.on('end', () => {
      if (!data) {
        req.body = {};
        return resolve({} as T);
      }
      try {
        const parsed = JSON.parse(data);
        req.body = parsed;
        resolve(parsed as T);
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}
