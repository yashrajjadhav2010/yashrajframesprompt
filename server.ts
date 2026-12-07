import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { handleStudioApiRequest } from './server/studioApi.mjs';

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function resolveRequestOrigin(req: http.IncomingMessage): string {
  const envUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) {
    const proto = forwardedProto || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  return envUrl || 'https://ais-pre-chhsym5csp4twzgw4k662t-339531309369.europe-west2.run.app';
}

const server = http.createServer(async (req, res) => {
  try {
    const handled = await handleStudioApiRequest(req, res);
    if (handled) return;

    const rawPath = (req.url || '/').split('?')[0];
    if (rawPath === '/robots.txt') {
      const origin = resolveRequestOrigin(req);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
      return;
    }
    if (rawPath === '/sitemap.xml') {
      const origin = resolveRequestOrigin(req);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n  <url><loc>${origin}/#explore</loc><changefreq>daily</changefreq><priority>0.9</priority></url>\n  <url><loc>${origin}/#framing</loc><changefreq>weekly</changefreq><priority>0.85</priority></url>\n  <url><loc>${origin}/#boards</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n  <url><loc>${origin}/#contact</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>\n</urlset>\n`);
      return;
    }

    const cleanRel = path.posix.normalize(rawPath).replace(/^(\.\.(\/|\\|$))+/, '');
    let filePath = path.join(DIST_DIR, cleanRel === '/' ? 'index.html' : cleanRel);

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.statusCode = 404;
      res.end('Build output missing. Run npm run build first.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'Internal server error' }));
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Yashraj Frames Studio server running on port ${PORT}`);
});
