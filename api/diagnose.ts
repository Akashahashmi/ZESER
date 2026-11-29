import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await import('../server');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      status: 'ok',
      service: 'zeser',
      check: 'express-backend-import',
      message: 'The full Express backend imported successfully.',
    }));
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error('ZESER backend startup diagnostic:', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      status: 'error',
      service: 'zeser',
      check: 'express-backend-import',
      errorName: err.name,
      errorMessage: err.message.slice(0, 500),
    }));
  }
}
