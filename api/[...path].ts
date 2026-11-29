import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server';

// A static import lets Vercel bundle server.ts and its dependencies into this
// function. A runtime dynamic import can point at a source file that isn't
// present in Vercel's deployed /var/task filesystem.
export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): void {
  app(req as never, res as never);
}
