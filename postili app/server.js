import { createServer } from 'http';
import { readFileSync, statSync, createReadStream, writeFileSync, mkdirSync, existsSync } from 'fs';
import { extname, join, normalize, dirname, relative, isAbsolute } from 'path';

const port = process.env.PORT || 8080;
const distDir = join(process.cwd(), 'dist');
const indexHtml = readFileSync(join(distDir, 'index.html'));
const mediaDir = process.env.MEDIA_DIR || '/data';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
};

function safePath(p) {
  const resolved = normalize(join(distDir, p));
  if (!resolved.startsWith(distDir)) return null;
  return resolved;
}

createServer((req, res) => {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const xfp = req.headers['x-forwarded-proto'];
    const enforceHttps = process.env.ENFORCE_HTTPS === 'true';
    const host = req.headers.host || '';
    if (enforceHttps && xfp === 'http' && !host.includes('localhost')) {
      const httpsUrl = `https://${host}${req.url}`;
      res.writeHead(301, { Location: httpsUrl });
      res.end();
      return;
    }
    let pathname = url.pathname;
    if (pathname.endsWith('/')) pathname += 'index.html';

    // Upload endpoint: POST /upload?path=<workspaceId/filename>&contentType=<mime>
    if (req.method === 'POST' && pathname === '/upload') {
      const filePathParam = url.searchParams.get('path');
      const contentType = url.searchParams.get('contentType') || 'application/octet-stream';
      if (!filePathParam) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing path' }));
        return;
      }
      const targetPath = normalize(join(mediaDir, filePathParam));
      const relToBase = relative(mediaDir, targetPath);
      if (relToBase.startsWith('..') || isAbsolute(relToBase)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid path' }));
        return;
      }
      try {
        const dir = dirname(targetPath);
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
          const buffer = Buffer.concat(chunks);
          writeFileSync(targetPath, buffer);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, size: buffer.length, contentType }));
        });
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to save file' }));
      }
      return;
    }

    // Serve media files from volume: GET /media/<workspaceId>/<filename>
    if (req.method === 'GET' && pathname.startsWith('/media/')) {
      const rel = pathname.replace('/media/', '');
      const filePath = normalize(join(mediaDir, rel));
      const relToBase = relative(mediaDir, filePath);
      if (relToBase.startsWith('..') || isAbsolute(relToBase)) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
        return;
      }
      try {
        const stats = statSync(filePath);
        if (stats.isFile()) {
          const type = mimeTypes[extname(filePath)] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' });
          createReadStream(filePath).pipe(res);
          return;
        }
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
    }

    const filePath = safePath(pathname);
    if (filePath) {
      try {
        const stats = statSync(filePath);
        if (stats.isFile()) {
          const type = mimeTypes[extname(filePath)] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' });
          createReadStream(filePath).pipe(res);
          return;
        }
      } catch {}
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(indexHtml);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
}).listen(port, () => {
  console.log(`Server listening on http://0.0.0.0:${port}`);
});
