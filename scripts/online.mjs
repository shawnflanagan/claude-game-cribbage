// Compile the server and the normal production assets into a single ESM Worker.
// No cloud account or credentials are needed for this step.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { build } from 'vite';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const files = {};
for (const path of [
  'index.html',
  ...readdirSync('dist/assets').map((f) => 'assets/' + f),
]) {
  const ext = extname(path);
  const type = types[ext];
  if (!type) throw new Error('Unknown asset: ' + path);
  const binary = ext === '.png' || ext === '.woff2';
  const body = readFileSync('dist/' + path, binary ? 'base64' : 'utf8');
  files['/' + path] = { type, body, binary };
}
if (!files['/index.html'].body.includes('src="/assets/'))
  throw new Error('Build with BASE_PATH=/ for the hosted table');
const [bundle] = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    minify: false,
    lib: { entry: 'scripts/worker-entry.mjs', formats: ['es'] },
  },
});
const code = bundle.output[0].code;
if (!code.includes('default')) throw new Error('Missing Worker export');
mkdirSync('dist/worker', { recursive: true });
writeFileSync(
  'dist/worker/index.js',
  'const __ASSETS__ = ' + JSON.stringify(files) + ';\n' + code,
);
