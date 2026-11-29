import type { IncomingMessage, ServerResponse } from 'node:http';

// Lightweight endpoint that does not import the full Express app.
// Confirms Vercel can execute a Node.js API function independently.
export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    status: 'ok',
    service: 'zeser',
    runtime: 'vercel-node',
    note: 'Isolated health function is running. Other API routes use the Express catch-all.',
  }));
}
