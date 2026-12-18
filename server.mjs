/* 로컬 실행 서버: Vercel 없이 public/ 정적 파일과 api/ 함수를 그대로 띄운다. 의존성 없음.
   node --env-file-if-exists=.env server.mjs   →  http://localhost:3000 */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const pub = join(root, 'public');
const PORT = +process.env.PORT || 3000;
const TYPES = { '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const api = {};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    const m = url.pathname.match(/^\/api\/([a-z]+)$/);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (m) {
      api[m[1]] ||= (await import(new URL('./api/' + m[1] + '.js', import.meta.url))).default;
      return await api[m[1]](req, res);
    }
    let p = normalize(join(pub, decodeURIComponent(url.pathname)));
    if (!p.startsWith(pub)) { res.statusCode = 403; return res.end() }
    if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
    if (!extname(p) && !(await stat(p).catch(() => null))) p += '.html';   /* Vercel cleanUrls와 같게: /privacy → privacy.html */
    const body = await readFile(p);
    res.setHeader('Content-Type', TYPES[extname(p)] || 'application/octet-stream');
    res.end(body);
  } catch (e) {
    res.statusCode = e.code === 'ENOENT' || e.code === 'ERR_MODULE_NOT_FOUND' ? 404 : 500;
    if (res.statusCode === 404) { res.setHeader('Content-Type', TYPES['.html']); return res.end(await readFile(join(pub, '404.html')).catch(() => 'not found')) }
    res.end(String(e.message));
  }
}).listen(PORT, () => console.log(`베프캠퍼스: http://localhost:${PORT}  (관리자: /admin.html)`));
