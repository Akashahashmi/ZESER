import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server';

// Explicit Node.js handler for Vercel's catch-all API function.
// Keep all existing Express API routes and middleware in server.ts.
export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): void {
  app(req as never, res as never);
}
