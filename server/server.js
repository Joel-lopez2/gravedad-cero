// Servidor local de Gravedad Cero: solo sirve los archivos del juego (en internet lo hace Vercel).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 8090;   // 2949-3989 están reservados por Windows en este PC
// Servidor local solo de archivos: las partidas van entre navegadores con PeerJS (el anfitrión hace de servidor).
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
};

const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400).end(); return; }   // dirección mal formada: antes tumbaba el servidor
  if (url === '/salud') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }   // comprobación del servicio de hosting
  const file = path.normalize(path.join(ROOT, url === '/' ? 'index.html' : url));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('No encontrado'); return; }
    const ext = path.extname(file), code = ['.html', '.js', '.css', '.json', '.svg'].includes(ext);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream',
      // html, js y css se revalidan siempre (nunca se mezcla código viejo con el nuevo); modelos, imágenes y sonidos se guardan una semana
      'Cache-Control': code ? 'no-cache' : 'public, max-age=604800' };
    // texto comprimido con gzip (main.js pasa de ~400 KB a ~100 KB)
    if (code && /gzip/.test(req.headers['accept-encoding'] || '')) {
      zlib.gzip(data, (e, gz) => {
        if (e) { res.writeHead(200, headers).end(data); return; }
        res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }).end(gz);
      });
      return;
    }
    res.writeHead(200, headers).end(data);
  });
});

server.listen(PORT, () => console.log(`Gravedad cero listo en http://localhost:${PORT}`));
