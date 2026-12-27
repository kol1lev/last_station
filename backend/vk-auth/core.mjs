// This module is server-only. No launch parameters, IDs or signatures are persisted.
const enc = new TextEncoder();
export const GAME_ORIGIN = 'https://kol1lev.github.io';
export const APP_ID = '54999719';
export const PATH = '/vk/verify';
export const MAX_BYTES = 8192;
const MAX_FIELDS = 64;

async function readBounded(body) {
  if (!body) return '';
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); throw new RangeError(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const b of chunks) { bytes.set(b, at); at += b.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

// Verify the current VK Games vk_* / sign launch format; never trust an unsigned identity.
export async function validLaunch(body, secret, now = Date.now()) {
  if (!secret || !body || body.length > MAX_BYTES) return false;
  const params = new URLSearchParams(body);
  const fields = new Map();
  let sign;
  for (const [key, val] of params) {
    if (key === 'sign' && sign === undefined) { sign = val; continue; }
    if (!/^vk_[a-z0-9_]+$/.test(key) || fields.has(key) || fields.size >= MAX_FIELDS) return false;
    fields.set(key, val);
  }
  if (fields.get('vk_app_id') !== APP_ID || !/^[1-9]\d{0,18}$/.test(fields.get('vk_user_id') || '') ||
      !fields.get('vk_platform') || !/^[A-Za-z0-9_-]{43}$/.test(sign || '')) return false;
  // Local freshness policy, NOT a timing requirement imposed by VK.
  const ts = fields.get('vk_ts');
  if (ts !== undefined) {
    if (!/^\d{10}$/.test(ts)) return false;
    const age = Math.floor(now / 1000) - Number(ts);
    if (age < -300 || age > 24 * 3600) return false;
  }
  const raw = atob(sign.replace(/-/g, '+').replace(/_/g, '/') + '=');
  if (btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').slice(0, -1) !== sign) return false;
  const mac = Uint8Array.from(raw, char => char.charCodeAt(0));
  const canonical = [...fields.keys()].sort().map(k => k + '=' + encodeURIComponent(fields.get(k))).join('&');
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name:'HMAC', hash:'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, mac, enc.encode(canonical));
}

// Aggregate only, per running instance, with no user, IP, or request identifiers.
// Gateways can add a shared quota across instances before routing to the app.
export function windowLimit(limit = 120, clock = Date.now) {
  let until = 0, count = 0;
  return () => {
    const now = clock();
    if (now >= until) { until = now + 60000; count = 0; }
    return ++count <= limit;
  };
}
export async function handle(request, secret, admit) {
  const origin = request.headers.get('origin');
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control':'no-store',
    Vary:'Origin', 'X-Content-Type-Options':'nosniff' };
  if (origin === GAME_ORIGIN) headers['Access-Control-Allow-Origin'] = GAME_ORIGIN;
  const reply = (status, ok = false) => new Response(status === 204 ? null : JSON.stringify({ok}), {status, headers});
  try {
    const url = new URL(request.url);
    if (url.pathname !== PATH || url.search) return reply(404);
    if (origin !== GAME_ORIGIN) return reply(403);
    if (request.method === 'OPTIONS') {
      if (request.headers.get('Access-Control-Request-Method') !== 'POST') return reply(405);
      headers['Access-Control-Allow-Methods']='POST';
      headers['Access-Control-Allow-Headers']='Content-Type';
      headers['Access-Control-Max-Age']='300';
      return reply(204);
    }
    if (request.method !== 'POST') return reply(405);
    if (!secret || typeof admit !== 'function') return reply(503);
    if (!await admit()) { headers['Retry-After']='60'; return reply(429); }
    if ((request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') return reply(415);
    if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return reply(413);
    let body;
    try { body = await readBounded(request.body); }
    catch (e) { return reply(e instanceof RangeError ? 413 : 400); }
    return await validLaunch(body, secret) ? reply(200, true) : reply(401);
  } catch { return reply(503); }
}
