import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.ts';

// Import the backend entry point with its explicit source extension so the
// Vercel bundler can resolve and include it in the function artifact.
export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  if (!app) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      status: 'error',
      service: 'zeser',
      check: 'express-backend-import',
      message: 'Express app did not initialize.',
    }));
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    status: 'ok',
    service: 'zeser',
    check: 'express-backend-import',
    message: 'The full Express backend imported successfully.',
  }));
}
