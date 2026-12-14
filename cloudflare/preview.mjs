import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from './worker.js';

const frontend = fileURLToPath(new URL('../frontend/', import.meta.url));
const databasePath = process.env.TREE_DATABASE_PATH || fileURLToPath(new URL('../.wrangler/test.sqlite3', import.meta.url));
mkdirSync(path.dirname(databasePath), { recursive: true });
const sqlite = new DatabaseSync(databasePath);
sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
if (!sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'trees'").get()) {
  sqlite.exec(readFileSync(new URL('./migrations/0001_trees.sql', import.meta.url), 'utf8'));
}
const db = { prepare(sql) {
  let values = [];
  return {
    bind(...params) { values = params; return this; },
    async first() { return sqlite.prepare(sql).get(...values) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...values) }; },
    async run() { const result = sqlite.prepare(sql).run(...values); return { success: true, meta: { changes: Number(result.changes) } }; },
  };
}};
const assets = { async fetch(request) {
  const name = decodeURIComponent(new URL(request.url).pathname);
  const file = path.resolve(frontend, '.' + (name === '/' ? '/index.html' : name));
  if (!file.startsWith(frontend) || !existsSync(file) || !/\.(js|html|css)$/.test(file)) return new Response('Not found', { status: 404 });
  const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
  return new Response(readFileSync(file), { headers: { 'Content-Type': type + '; charset=utf-8' } });
}};
http.createServer(async (incoming, outgoing) => {
  try {
    const chunks = []; for await (const chunk of incoming) chunks.push(chunk);
    const request = new Request(`http://localhost:${process.env.PORT || 8090}${incoming.url}`, {
      method: incoming.method, headers: incoming.headers,
      body: ['GET', 'HEAD'].includes(incoming.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await worker.fetch(request, { DB: db, ASSETS: assets });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch { outgoing.writeHead(500); outgoing.end('Preview failed'); }
}).listen(Number(process.env.PORT || 8090), '127.0.0.1', () => console.log(`Local: http://localhost:${process.env.PORT || 8090}`));
