// Yandex Cloud Functions: Node.js 22, ZIP upload, entry point index.handler.
// Use the plain function URL with no path suffix and no ?integration=raw.
const runtime = import('./core.mjs').then(core => ({ ...core, limit:core.windowLimit() }));
exports.handler = async function handler(event) {
  const {handle, limit, APP_ID, GAME_ORIGIN, MAX_BYTES, PATH} = await runtime;
  let origin = null;
  const reject = statusCode => ({
    statusCode, headers:{'Content-Type':'application/json','Cache-Control':'no-store',
      'Access-Control-Allow-Origin':GAME_ORIGIN, Vary:'Origin'}, body:'{"ok":false}', isBase64Encoded:false
  });
  try {
    if (!event || !event.httpMethod || typeof event.headers !== 'object' || !event.headers) return reject(400);
    const headers = new Headers(event.headers);
    origin = headers.get('origin');
    if (origin !== GAME_ORIGIN) return reject(403);
    if (process.env.VK_APP_ID !== APP_ID || !process.env.VK_APP_SECRET) return reject(503);
    if (Object.keys(event.queryStringParameters || {}).length || Object.keys(event.multiValueQueryStringParameters || {}).length) return reject(400);
    const method = event.httpMethod;
    if (method !== 'POST' && method !== 'OPTIONS') return reject(405);
    let body;
    if (method === 'POST') {
      const raw = event.body ?? '';
      if (typeof raw !== 'string') return reject(400);
      if (event.isBase64Encoded) {
        if (raw.length > 4*Math.ceil(MAX_BYTES/3)) return reject(413);
        if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw)) return reject(400);
        body = Buffer.from(raw,'base64');
        if (body.length > MAX_BYTES) return reject(413);
      } else {
        if (Buffer.byteLength(raw,'utf8') > MAX_BYTES) return reject(413);
        body = raw;
      }
    }
    // Direct function URLs do not include /vk/verify in the public invocation path.
    const result = await handle(new Request('https://internal.invalid'+PATH,{method,headers,body}),process.env.VK_APP_SECRET,limit);
    const responseHeaders = Object.fromEntries(result.headers);
    // Explicit for every response: never allow the cloud proxy's default wildcard.
    responseHeaders['access-control-allow-origin'] = GAME_ORIGIN;
    return {statusCode:result.status, headers:responseHeaders, body:await result.text(), isBase64Encoded:false};
  } catch { return reject(400); }
};
