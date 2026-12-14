import { readdir, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'frontend');
const output = path.join(root, 'dist-pages');
async function copy(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'tests') continue;
    const from = path.join(directory, entry.name);
    if (entry.isDirectory()) { await copy(from); continue; }
    if (!/\.(js|html|css)$/.test(entry.name)) continue;
    const to = path.join(output, path.relative(source, from));
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(from, to);
  }
}
await mkdir(output, { recursive: true });
await copy(source);
const api = await readFile(path.join(root, 'cloudflare/api.js'), 'utf8');
await writeFile(path.join(output, '_worker.js'), `${api}\nexport default { async fetch(request, env) {
  if (new URL(request.url).pathname.startsWith('/api/')) return api(request, env);
  return env.ASSETS.fetch(request);
}};\n`);
await writeFile(path.join(output, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }));
console.log('Built Cloudflare Pages with the existing frontend and D1 API.');
