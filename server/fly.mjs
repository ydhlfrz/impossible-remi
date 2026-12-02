// Server mandiri untuk Fly.io: satu proses Node yang menyajikan hasil build
// Vite (dist/) sebagai file statis DAN menangani /api/* lewat handler yang sama
// dengan adaptor Vercel (api/index.js). Jalankan: `npm start` (PORT, default 8080).
// Lingkungan: SUPABASE_URL + SUPABASE_SERVICE_KEY (wajib di produksi; tanpa
// keduanya store jatuh ke MemoryStore — data hilang saat mesin dimatikan).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './handler.js';
import { getStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 8080);
const store = getStore(process.env);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': status === 200 ? 'public, max-age=3600' : 'no-store' });
  res.end(body);
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  // Cegah path traversal: semua file harus berada di dalam dist/.
  const file = path.resolve(DIST, rel || 'index.html');
  if (!file.startsWith(DIST + path.sep) && file !== DIST) { send(res, 403, 'forbidden', 'text/plain'); return; }
  let target = file;
  try {
    const st = await fs.promises.stat(target);
    if (st.isDirectory()) target = path.join(target, 'index.html');
  } catch {
    // SPA fallback: rute non-API yang bukan file -> index.html
    target = path.join(DIST, 'index.html');
  }
  try {
    const data = await fs.promises.readFile(target);
    send(res, 200, data, MIME[path.extname(target).toLowerCase()] || 'application/octet-stream');
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      let raw = '';
      for await (const ch of req) {
        raw += ch;
        if (raw.length > 65536) { send(res, 413, JSON.stringify({ error: 'too_large' })); return; }
      }
      const out = await handle(
        { method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body: raw ? raw : undefined, headers: req.headers, ip: req.socket.remoteAddress },
        { store, env: process.env, now: () => Date.now() },
      );
      res.writeHead(out.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(out.body));
      return;
    }
    await serveStatic(req, res);
  } catch (err) {
    console.error('[fly]', err);
    if (!res.headersSent) send(res, 500, JSON.stringify({ error: 'server_error' }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Impossible Remi di http://0.0.0.0:${PORT} (store: ${process.env.SUPABASE_URL ? 'supabase' : process.env.UPSTASH_REDIS_REST_URL ? 'upstash' : 'memory'})`);
});
