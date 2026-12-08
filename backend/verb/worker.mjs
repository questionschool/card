const SITE_ORIGIN = 'https://card.questionschool.net';
const HOUR = 60 * 60 * 1000;
const WINDOW = 10 * 60 * 1000;
const encoder = new TextEncoder();
function hex(bytes) { return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
async function digest(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}
async function samePassword(expected, supplied) {
  const a = await digest(expected), b = await digest(supplied);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function reply(data, status = 200) {
  const headers = {
    'Access-Control-Allow-Origin': SITE_ORIGIN, 'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Verb-Session',
    'Access-Control-Max-Age': '3600', 'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff'
  };
  return new Response(data === null ? null : JSON.stringify(data), {status, headers});
}
async function readJson(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  let size = 0, text = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 4096) { await reader.cancel(); return null; }
      text += decoder.decode(chunk.value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch { return null; }
}
async function handle(request, env) {
  const path = new URL(request.url).pathname, method = request.method;
  if (path === '/' && method === 'GET') return Response.redirect(SITE_ORIGIN + '/verb/',302);
  const origin = request.headers.get('Origin');
  if (origin && origin !== SITE_ORIGIN) return reply({error:'origin'},403);
  if (method === 'OPTIONS') return reply(null,204);
  if (path === '/api/stats') {
    if (method === 'POST') {
      if (origin !== SITE_ORIGIN) return reply({error:'origin'},403);
      const body = await readJson(request);
      if (!['visit','share'].includes(body?.event) || typeof body.browser !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(body.browser)) {
        return reply({error:'invalid_event'},400);
      }
      await env.DB.prepare(`INSERT INTO collection_visitor(browser_hash,shared) VALUES(?,?)
        ON CONFLICT(browser_hash) DO UPDATE SET shared=1
        WHERE excluded.shared=1 AND collection_visitor.shared=0`)
        .bind(await digest(body.browser),body.event==='share'?1:0).run();
    } else if (method !== 'GET') return reply({error:'method'},405);
    return reply(await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM collection_visitor) AS visitors,
      (SELECT COUNT(*) FROM collection_visitor WHERE shared=1) AS sharers`).first());
  }
  if (path === '/api/questions' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT card_id AS id, field, text, revision FROM question_text ORDER BY card_id, field').all();
    return reply({questions:rows.results});
  }
  const write = /^\/api\/questions\/(0[1-9]|[1-5][0-9]|6[0-4])\/(question|action)$/.exec(path);
  if (!(path === '/api/session' || (write && method === 'PUT'))) return reply({error:'not_found'},404);
  const now = Date.now();
  if (method === 'POST' && path === '/api/session') {
    if (!env.VERB_ADMIN_PASSWORD) return reply({error:'unavailable'},503);
    const body = await readJson(request);
    if (typeof body?.password !== 'string' || !body.password.length || body.password.length > 256) return reply({error:'invalid_login'},400);
    const client = await digest(env.VERB_ADMIN_PASSWORD + ':' + (request.headers.get('CF-Connecting-IP') || 'shared'));
    const result = await env.DB.prepare(`INSERT INTO login_window(client,started,attempts) VALUES(?,?,1)
      ON CONFLICT(client) DO UPDATE SET
      attempts=CASE WHEN started <= ? THEN 1 ELSE attempts+1 END,
      started=CASE WHEN started <= ? THEN excluded.started ELSE started END RETURNING attempts`)
      .bind(client,now,now-WINDOW,now-WINDOW).first();
    if (result.attempts > 8) return reply({error:'too_many_attempts'},429);
    if (!(await samePassword(env.VERB_ADMIN_PASSWORD,body.password))) return reply({error:'invalid_login'},401);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const expires = now + HOUR;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM login_window WHERE client=? OR started<=?').bind(client,now-WINDOW),
      env.DB.prepare('DELETE FROM admin_session WHERE expires<=?').bind(now),
      env.DB.prepare('INSERT INTO admin_session(digest,expires) VALUES(?,?)').bind(await digest(token),expires)
    ]);
    return reply({token,expires});
  }
  const token = request.headers.get('X-Verb-Session') || '';
  if (!/^[0-9a-f]{64}$/.test(token)) return reply({error:'unauthorized'},401);
  const key = await digest(token);
  const session = await env.DB.prepare('SELECT expires FROM admin_session WHERE digest=? AND expires>?').bind(key,now).first();
  if (!session) return reply({error:'unauthorized'},401);
  if (path === '/api/session') {
    if (method === 'GET') return reply({expires:session.expires});
    if (method !== 'DELETE') return reply({error:'method'},405);
    await env.DB.prepare('DELETE FROM admin_session WHERE digest=?').bind(key).run();
    return reply({ok:true});
  }
  const body = await readJson(request);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 240 || !Number.isSafeInteger(body?.revision) || body.revision < 0) return reply({error:'invalid_question'},400);
  const [,id,field] = write, revision = body.revision;
  const row = await env.DB.prepare(`INSERT INTO question_text(card_id,field,text,revision)
    SELECT ?,?,?,1 WHERE ?=0 OR EXISTS(SELECT 1 FROM question_text WHERE card_id=? AND field=?)
    ON CONFLICT(card_id,field) DO UPDATE SET text=excluded.text, revision=question_text.revision+1
    WHERE question_text.revision=? RETURNING card_id AS id,field,text,revision`)
    .bind(id,field,text,revision,id,field,revision).first();
  return row ? reply(row) : reply({error:'changed'},409);
}
export default { async fetch(request, env) {
  try { return await handle(request, env); }
  catch { return reply({error:'unavailable'},503); }
}};
