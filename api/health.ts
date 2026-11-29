import type { VercelRequest, VercelResponse } from '@vercel/node';

// This lightweight endpoint deliberately avoids importing the full Express app.
// It confirms Vercel can execute Node.js API functions independently.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({
    status: 'ok',
    service: 'zeser',
    runtime: 'vercel-node',
    note: 'Isolated health function is running. Full API routes are served by the catch-all function.',
  });
}
