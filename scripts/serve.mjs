// One local database shared by all browsers, reset on server restart.
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { localDatabase } from '../src/server/local.ts';

const schema = readdirSync('drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync('drizzle/' + f, 'utf8'))
  .join('\n');
const DB = localDatabase(schema);
const dev = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? (dev ? 5173 : 4173));

function respond(handle) {
  return async (req, res) => {
    try {
      const request = new Request('http://' + req.headers.host + req.url, {
        headers: req.headers,
        method: req.method,
        ...(['GET', 'HEAD'].includes(req.method)
          ? {}
          : { body: Readable.toWeb(req), duplex: 'half' }),
      });
      const response = await handle(request, { DB });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
  };
}
if (dev) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { port, strictPort: true },
    plugins: [
      {
        name: 'local-table',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url !== '/api/table') return next();
            const { handleTable } = await server.ssrLoadModule(
              '/src/server/table.ts',
            );
            await respond((request) => handleTable(request, DB))(req, res);
          });
        },
      },
    ],
  });
  await vite.listen();
  vite.printUrls();
} else {
  const { default: worker } = await import('../dist/worker/index.js');
  createServer(respond(worker.fetch)).listen(port, 'localhost', () =>
    console.log('Cribbage at http://localhost:' + port),
  );
}
