import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server';

// This route intentionally imports the Express app statically so Vercel's
// function bundler includes the backend rather than looking for server.ts at runtime.
export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  // Referencing the app also ensures the import is retained by the bundler.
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
