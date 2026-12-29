// Login admin: satu password, sesi disimpan sebagai cookie yang nggak bisa dibaca skrip.
export const jawab = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const heks = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
export const sha = async t => heks(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export const acak = n => heks(crypto.getRandomValues(new Uint8Array(n)));
export async function olah(sandi, garam) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(sandi), 'PBKDF2', false, ['deriveBits']);
  return heks(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(garam), iterations: 10000 }, k, 256));
}
export const sama = (a, b) => { if (!a || !b || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
export const ambil = async (DB, k) => (await DB.prepare('SELECT v FROM atur WHERE k=?').bind(k).first())?.v ?? null;
export const taruh = (DB, k, v) => DB.prepare('INSERT INTO atur(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, String(v));
export const HARI = 864e5;
export const kue = (t, u) => `belah_admin=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${u}; Secure`;
export async function sesi(request, DB) {
  const t = /(?:^|;\s*)belah_admin=([0-9a-f]{64})/.exec(request.headers.get('cookie') || '')?.[1];
  if (!t) return null;
  const h = await sha(t), r = await DB.prepare('SELECT habis FROM sesi WHERE t=?').bind(h).first();
  return r && r.habis > Date.now() ? h : null;
}
