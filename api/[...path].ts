import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.ts';

// Keep the TypeScript extension explicit so the Vercel function bundler can
// resolve the backend entry point instead of emitting an extensionless ESM import.
export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): void {
  app(req as never, res as never);
}
