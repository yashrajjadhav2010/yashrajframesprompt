import tailwindcss from '@tailwindcss/vite';
import {build as esbuildBundle} from 'esbuild';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA, type ManifestOptions} from 'vite-plugin-pwa';
import {handleStudioApiRequest} from './server/studioApi.mjs';

const PWA_MANIFEST: Partial<ManifestOptions> = {
  id: '/',
  name: 'YASHRAJ FRAMES – AI STUDIO',
  short_name: 'Yashraj AI',
  description: 'AI photo-editing prompt library, wall framing studio, and cloud workspace for Yashraj Frames.',
  theme_color: '#0B0C0E',
  background_color: '#0B0C0E',
  display: 'standalone',
  start_url: '/',
  scope: '/',
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

function studioApiPlugin(hmrDisabled: boolean) {
  let cachedDevSwCode: string | null = null;

  return {
    name: 'yashraj-studio-api',
    transformIndexHtml(html: string) {
      if (hmrDisabled && !html.includes('manifest.webmanifest')) {
        return html.replace(
          '</head>',
          '    <link rel="manifest" href="/manifest.webmanifest" />\n  </head>'
        );
      }
      return html;
    },
    configureServer(server: {middlewares: {use: (fn: (req: any, res: any, next: () => void) => void) => void}}) {
      server.middlewares.use(async (req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];

        if (reqPath === '/robots.txt' || reqPath === '/sitemap.xml') {
          const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
          const origin = host ? `${proto}://${host}` : 'https://ais-pre-chhsym5csp4twzgw4k662t-339531309369.europe-west2.run.app';
          res.statusCode = 200;
          if (reqPath === '/robots.txt') {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
          } else {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n  <url><loc>${origin}/#explore</loc><changefreq>daily</changefreq><priority>0.9</priority></url>\n  <url><loc>${origin}/#framing</loc><changefreq>weekly</changefreq><priority>0.85</priority></url>\n  <url><loc>${origin}/#boards</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n  <url><loc>${origin}/#contact</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>\n</urlset>\n`);
          }
          return;
        }

        if (hmrDisabled && reqPath === '/manifest.webmanifest') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(PWA_MANIFEST, null, 2));
          return;
        }

        if (hmrDisabled && reqPath === '/sw.js') {
          try {
            if (!cachedDevSwCode) {
              const result = await esbuildBundle({
                entryPoints: [path.resolve(import.meta.dirname || '.', 'src/sw.js')],
                bundle: true,
                write: false,
                format: 'iife',
                platform: 'browser',
                define: {
                  'self.__WB_MANIFEST': '[]',
                  'process.env.NODE_ENV': '"development"',
                },
              });
              cachedDevSwCode = result.outputFiles?.[0]?.text || '';
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(cachedDevSwCode);
            return;
          } catch (err) {
            console.error('Dev SW bundle error:', err);
          }
        }

        if (req.url && req.url.startsWith('/api/')) {
          try {
            const handled = await handleStudioApiRequest(req, res);
            if (handled) return;
          } catch (err) {
            console.error('Vite Studio API middleware error:', err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ok: false, error: 'Internal server error'}));
              return;
            }
          }
        }
        next();
      });
    },
  };
}

export default defineConfig(() => {
  if (process.env.VITE_CLERK_PUBLISHABLE_KEY?.trim().startsWith('sk_')) {
    delete process.env.VITE_CLERK_PUBLISHABLE_KEY;
  }
  if (process.env.VITE_SUPABASE_ANON_KEY?.trim().startsWith('sb_secret_')) {
    delete process.env.VITE_SUPABASE_ANON_KEY;
  }

  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  return {
    envPrefix: ['VITE_', 'CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'],
    plugins: [
      tailwindcss(),
      studioApiPlugin(hmrDisabled),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: PWA_MANIFEST,
        injectManifest: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        },
        devOptions: {
          // Disable vite-plugin-pwa dev HMR script when DISABLE_HMR=true so registerDevSW() never calls undefined transport.send()
          enabled: !hmrDisabled,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: !hmrDisabled,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: hmrDisabled ? null : {},
    },
  };
});
