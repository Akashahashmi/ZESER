import app from '../server';

// Vercel catch-all function for the existing Express /api/* routes.
// The Vite frontend is deployed separately as static output from dist/.
export default app;
