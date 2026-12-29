import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

function apiDevServer(env: Record<string, string>): Plugin {
  return {
    name: 'api-dev-server',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();
        const pathname = req.url.split('?')[0];
        const name = pathname.split('/')[2];
        if (!name || !/^[a-z0-9-]+$/i.test(name)) return next();
        for (const [key, value] of Object.entries(env)) {
          if (process.env[key] === undefined) process.env[key] = value;
        }
        try {
          const mod = await server.ssrLoadModule('/server/entry.ts');
          if (typeof mod.default !== 'function') return next();
          await mod.default(req as any, res as any);
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          console.error('API dev error', err);
          if (!res.headersSent) res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Internal server error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), apiDevServer(env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './app'),
        '@db': path.resolve(__dirname, './db'),
        '@lib': path.resolve(__dirname, './lib'),
      },
    },
    server: {
      port: 5173,
    },
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
  };
});
