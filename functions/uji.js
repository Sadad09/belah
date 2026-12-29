import { sesi } from './_sesi.js';
// Versi uji cuma kebuka buat yang udah login di halaman admin.
export async function onRequestGet({ request, env, next }) {
  if (!env.DB || !await sesi(request, env.DB)) return new Response(null, { status: 302, headers: { location: '/hommeadminbelah', 'cache-control': 'no-store' } });
  const r = await next(), h = new Headers(r.headers);
  h.set('cache-control', 'private, no-store'); h.set('x-robots-tag', 'noindex');
  return new Response(r.body, { status: r.status, headers: h });
}
