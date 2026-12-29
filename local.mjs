// Helyi tesztszerver: kiszolgálja a docs/ mappát és egy memóriában tartott dokumentumtárat.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, 'docs');
const port = Number(process.env.PORT || 8090);
const docs = new Map();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const json = (res, code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
const body = req => new Promise(r => { let s = ''; req.on('data', c => s += c); req.on('end', () => r(s ? JSON.parse(s) : {})); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    const op = url.pathname.slice(5);
    if (op === 'doc' && req.method === 'GET') return json(res, 200, { data: docs.get(url.searchParams.get('path')) ?? null });
    if (op === 'col') {
      const p = url.searchParams.get('path') + '/';
      const depth = p.split('/').length;
      const items = [...docs.entries()].filter(([k]) => k.startsWith(p) && k.split('/').length === depth).map(([, v]) => v);
      return json(res, 200, { items });
    }
    if (op === 'doc' && req.method === 'POST') { const b = await body(req); docs.set(b.path, b.data); return json(res, 200, { ok: true }); }
    if (op === 'del') { const b = await body(req); docs.delete(b.path); return json(res, 200, { ok: true }); }
    return json(res, 404, { error: 'ismeretlen' });
  }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404); res.end('Nincs ilyen fájl'); }
}).listen(port, () => console.log('Alapítók helyben: http://localhost:' + port + '/'));
