import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const PORT = 4173;
const URL_APP = `http://localhost:${PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
};

function openWindow() {
  const e = process.env;
  const candidates = [
    `${e['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${e.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${e.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    `${e['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
    `${e.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  ];
  const exe = candidates.find((p) => !p.startsWith('undefined') && fs.existsSync(p));
  const child = exe
    ? spawn(exe, [`--app=${URL_APP}`], { detached: true, stdio: 'ignore' })
    : spawn('cmd', ['/c', 'start', '""', URL_APP], { detached: true, stdio: 'ignore' });
  child.unref();
}

function serve(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__archruler') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('archruler');
  }
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  let file = path.normalize(path.join(dist, rel));
  if (file !== dist && !file.startsWith(dist + path.sep)) {
    res.writeHead(403); return res.end('403');
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(rel)) { res.writeHead(404); return res.end('404'); }
    file = path.join(dist, 'index.html');
  }
  const isIndex = file === path.join(dist, 'index.html');
  const headers = { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' };
  if (isIndex) headers['Cache-Control'] = 'no-cache';
  else if (file.startsWith(path.join(dist, 'assets') + path.sep)) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

function probe() {
  return new Promise((resolve) => {
    const r = http.get({ host: '127.0.0.1', port: PORT, path: '/__archruler', timeout: 800 }, (res) => {
      let b = '';
      res.on('data', (d) => (b += d));
      res.on('end', () => resolve(b === 'archruler' ? 'ours' : 'other'));
    });
    r.on('timeout', () => { r.destroy(); resolve('none'); });
    r.on('error', () => resolve('none'));
  });
}

function busy() {
  console.error(`ArchRuler: ${PORT} portu başka bir uygulama tarafından kullanılıyor.`);
  process.exit(1);
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  const r = spawnSync('npm run build', { cwd: root, shell: true, stdio: 'inherit' });
  if (r.status !== 0) { console.error('ArchRuler: build başarısız.'); process.exit(1); }
}

const state = await probe();
if (state === 'ours') { openWindow(); process.exit(0); }
if (state === 'other') busy();

const server = http.createServer(serve);
server.on('error', (err) => (err.code === 'EADDRINUSE' ? busy() : (console.error(err), process.exit(1))));
server.listen(PORT, '127.0.0.1', () => {
  console.log(`ArchRuler ${URL_APP} hazır`);
  openWindow();
});
