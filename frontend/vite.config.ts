import { existsSync, createReadStream, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const UI_DOCS_DIR = fileURLToPath(new URL('./dist/ui', import.meta.url));
const PACKAGE_JSON_PATH = fileURLToPath(new URL('./package.json', import.meta.url));
const APP_VERSION: string = (JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf-8')) as { version: string }).version;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function createUiStaticMiddleware(): Connect.NextHandleFunction {
  return (req, res, next) => {
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0];

    if (pathname === '/ui') {
      res.writeHead(302, { Location: '/ui/' });
      res.end();
      return;
    }

    if (!pathname.startsWith('/ui/')) {
      next();
      return;
    }

    if (!existsSync(path.join(UI_DOCS_DIR, 'index.html'))) {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><html><body style="font-family:sans-serif;padding:2rem;"><h1>Storybook Design System not built yet</h1><p>Run <code>pnpm --dir frontend run build-storybook</code> to serve <code>/ui</code>.</p></body></html>',
      );
      return;
    }

    const relativePart = decodeURIComponent(pathname.slice('/ui/'.length)) || 'index.html';
    const candidate = path.resolve(UI_DOCS_DIR, relativePart);
    const rootWithSep = UI_DOCS_DIR.endsWith(path.sep) ? UI_DOCS_DIR : `${UI_DOCS_DIR}${path.sep}`;

    if (candidate !== UI_DOCS_DIR && !candidate.startsWith(rootWithSep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    let targetFile = candidate;

    if (!existsSync(targetFile) || statSync(targetFile).isDirectory())
      targetFile = path.join(UI_DOCS_DIR, 'index.html');

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    createReadStream(targetFile).pipe(res);
  };
}

function serveStorybookUiPlugin(): Plugin {
  return {
    name: 'serve-storybook-ui',
    configureServer(server) {
      server.middlewares.use(createUiStaticMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createUiStaticMiddleware());
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    react(),
    tailwindcss(),
    serveStorybookUiPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.png', 'logo.png', 'icon-192.png', 'icon-512.png'],
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/ui/, /^\/api/],
      },
      manifest: {
        name: 'Time to Work',
        short_name: 'Time to Work',
        description: 'Track daily working hours, lunch breaks, time off, and expected finishing time.',
        theme_color: '#0f172a',
        background_color: '#f8fafc',
        display: 'standalone',
        scope: '/',
        start_url: '/tracking',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
