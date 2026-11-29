import type { IncomingMessage, ServerResponse } from 'node:http';

// Load the application inside the request so startup/import failures can be
// returned as a useful JSON diagnostic instead of Vercel's opaque 500 page.
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const { default: app } = await import('../server');
    app(req as never, res as never);
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error('ZESER Express startup failed:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        status: 'error',
        service: 'zeser',
        check: 'express-startup',
        errorName: err.name,
        errorMessage: err.message.slice(0, 500),
      }));
    }
  }
}
