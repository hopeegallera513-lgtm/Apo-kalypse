import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { MultiplayerPlazaServer } from './server/plazaServer';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/multiplayer',
    maxPayload: 256 * 1024,
  });

  const plazaServer = new MultiplayerPlazaServer(wss);

  app.get('/api/health', (_req, res) => {
    const status = plazaServer.getStatusSummary();
    res.json({
      ok: true,
      plaza: status,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[APO-KALYPSE] Server listening on http://0.0.0.0:${PORT} (Plaza cap: 15)`);
  });

  process.on('SIGTERM', () => {
    plazaServer.dispose();
    server.close();
  });
}

startServer().catch((err) => {
  console.error('Failed to start APO-KALYPSE server:', err);
  process.exit(1);
});
