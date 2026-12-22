import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Simple server-side 15s cache middleware for OpenSky Network to avoid browser CORS & rate limits.
 */
function openSkyCachePlugin(): Plugin {
  const cache = new Map<string, { ts: number; body: string }>();

  return {
    name: 'opensky-cache-proxy',
    configureServer(server) {
      server.middlewares.use('/api/opensky', async (req, res) => {
        const key = req.url || 'all';
        const now = Date.now();
        const cached = cache.get(key);

        if (cached && now - cached.ts < 15000) {
          res.setHeader('Content-Type', 'application/json');
          res.end(cached.body);
          return;
        }

        try {
          const targetUrl = `https://opensky-network.org/api/states/all${key === '/' ? '' : key}`;
          const upstream = await fetch(targetUrl, {
            headers: { Accept: 'application/json' },
          });
          if (!upstream.ok) {
            res.statusCode = upstream.status;
            res.end(JSON.stringify({ error: `Upstream ${upstream.status}` }));
            return;
          }
          const body = await upstream.text();
          cache.set(key, { ts: now, body });
          res.setHeader('Content-Type', 'application/json');
          res.end(body);
        } catch (err) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    base: process.env.GITHUB_ACTIONS ? '/aero-radar-3d/' : '/',
    plugins: [react(), openSkyCachePlugin()],
    server: {
      proxy: {
        '/api/aviation': {
          target: 'http://api.aviationstack.com',
          changeOrigin: true,
          rewrite: (path) => {
            const url = new URL(path, 'http://localhost');
            if (env.AVIATIONSTACK_API_KEY) {
              url.searchParams.set('access_key', env.AVIATIONSTACK_API_KEY);
            }
            return `/v1/flights${url.search}`;
          },
        },
      },
    },
  };
});
