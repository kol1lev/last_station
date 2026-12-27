// Node 22+. Bind to loopback by default; use a trusted TLS reverse proxy in production.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { handle, windowLimit } from './core.mjs';

export function createVerifierServer(secret, limit = windowLimit()) {
  const server = createServer({maxHeaderSize:8192, requestTimeout:10000, headersTimeout:8000}, async (req, res) => {
    try {
      const method = req.method || 'GET';
      const request = new Request(new URL(req.url || '/', 'http://localhost'), {
        method, headers: req.headers, duplex:'half',
        body: method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(req),
      });
      const result = await handle(request, secret, limit);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.writeHead(400, { 'Cache-Control':'no-store' });
      res.end();
    }
  });
  server.maxHeadersCount = 64;
  server.keepAliveTimeout = 5000;
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createVerifierServer(process.env.VK_APP_SECRET).listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1');
}
