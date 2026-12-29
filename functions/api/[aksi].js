// Simpanan pemain: nama + kode. Nggak nyimpen email, IP, atau data pribadi lain.
const HURUF = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const NAMA = /^[A-Za-z0-9_.]{3,14}$/;
const LARANG = /polisi|polri|police|\btni\b|presiden|menteri|gubernur|admin|kontol|memek|ngentot|jancok|bangsat|anjing|babi|nigg|fuck|hitler|nazi/i;
const MAKS = 200000; // skor di atas ini nggak masuk akal, diabaikan
const MOBIL = ['wibawa', 'moge', 'dalmas', 'provos', 'gelap'];
const jawab = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const acak = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => HURUF[b % HURUF.length]).join('');
const cincang = async (n, k) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('belah:' + n.toLowerCase() + ':' + k.toUpperCase())))].map(b => b.toString(16).padStart(2, '0')).join('');
const bulat = (v, m) => Math.max(0, Math.min(m, Math.round(+v || 0)));

async function periksa(DB, nama, kode) {
  if (!NAMA.test(nama || '') || !/^[A-Za-z0-9]{8}$/.test(kode || '')) return { e: 'Nama atau kodenya salah.', s: 401 };
  const p = await DB.prepare('SELECT * FROM pemain WHERE nama=?').bind(nama).first(), kini = Date.now();
  if (!p) return { e: 'Nama atau kodenya salah.', s: 401 };
  if (p.kunci > kini) return { e: 'Kebanyakan salah kode. Coba lagi 15 menit lagi.', s: 429 };
  if (p.kode !== await cincang(p.nama, kode)) {
    const g = p.gagal + 1;
    await DB.prepare('UPDATE pemain SET gagal=?,kunci=? WHERE nama=?').bind(g >= 8 ? 0 : g, g >= 8 ? kini + 9e5 : 0, p.nama).run();
    return { e: 'Nama atau kodenya salah.', s: 401 };
  }
  if (p.gagal) await DB.prepare('UPDATE pemain SET gagal=0 WHERE nama=?').bind(p.nama).run();
  return { p };
}

export async function onRequest({ request, env, params }) {
  const DB = env.DB, aksi = params.aksi, kini = Date.now();
  if (!DB) return jawab({ e: 'Penyimpanan belum siap.' }, 503);
  try {
    if (request.method === 'GET' && aksi === 'papan') {
      const r = await DB.prepare('SELECT nama,top,mobil,rute FROM pemain WHERE top>0 AND sembunyi=0 ORDER BY top DESC,diubah ASC LIMIT 10').all();
      const n = new URL(request.url).searchParams.get('nama');
      let saya = null;
      if (n && NAMA.test(n)) saya = await DB.prepare('SELECT top,(SELECT COUNT(*) FROM pemain q WHERE q.top>p.top AND q.sembunyi=0)+1 AS ke FROM pemain p WHERE nama=? AND top>0 AND sembunyi=0').bind(n).first();
      return jawab({ papan: r.results, saya });
    }
    if (request.method === 'GET' && aksi === 'atur') {
      const r = await DB.prepare("SELECT k,v FROM atur WHERE k IN('tahap','kabar')").all(), a = Object.fromEntries(r.results.map(q => [q.k, q.v]));
      return jawab({ tahap: +a.tahap || 100, kabar: a.kabar || '' });
    }
    if (request.method !== 'POST') return jawab({ e: 'Nggak ada.' }, 404);
    const o = request.headers.get('origin');
    if (o && new URL(o).host !== new URL(request.url).host) return jawab({ e: 'Nggak boleh dari sini.' }, 403);
    const isi = await request.text();
    if (isi.length > 16000) return jawab({ e: 'Kegedean.' }, 413);
    const d = JSON.parse(isi || '{}');
    if (aksi === 'jejak') {
      // cuma hitungan harian, nggak nyimpen siapa yang buka
      const k = { buka: 'buka', main: 'main' }[d.e];
      if (!k) return jawab({ e: 'Nggak ada.' }, 400);
      await DB.prepare(`INSERT INTO harian(hari,${k}) VALUES(?,1) ON CONFLICT(hari) DO UPDATE SET ${k}=${k}+1`).bind(new Date(kini + 252e5).toISOString().slice(0, 10)).run();
      return jawab({ ok: 1 });
    }
    if (aksi === 'daftar') {
      if (!NAMA.test(d.nama || '')) return jawab({ e: 'Pakai 3 sampai 14 huruf atau angka, tanpa spasi.' }, 400);
      if (LARANG.test(d.nama)) return jawab({ e: 'Nama itu nggak bisa dipakai.' }, 400);
      const c = await DB.prepare('SELECT COUNT(*) n FROM pemain WHERE dibuat>?').bind(kini - 36e5).first();
      if (c.n > 500) return jawab({ e: 'Lagi rame banget. Coba lagi nanti.' }, 429);
      const kode = acak();
      const r = await DB.prepare('INSERT OR IGNORE INTO pemain(nama,kode,dibuat,diubah) VALUES(?,?,?,?)').bind(d.nama, await cincang(d.nama, kode), kini, kini).run();
      if (!r.meta.changes) return jawab({ e: 'Nama itu udah dipakai. Pilih yang lain.' }, 409);
      return jawab({ nama: d.nama, kode });
    }
    if (aksi === 'masuk') {
      const q = await periksa(DB, d.nama, d.kode);
      return q.e ? jawab({ e: q.e }, q.s) : jawab({ nama: q.p.nama, data: JSON.parse(q.p.data) });
    }
    if (aksi === 'simpan') {
      const q = await periksa(DB, d.nama, d.kode);
      if (q.e) return jawab({ e: q.e }, q.s);
      if (!d.data || typeof d.data !== 'object') return jawab({ e: 'Datanya kosong.' }, 400);
      const top = +d.top <= MAKS && MOBIL.includes(d.mobil) ? bulat(d.top, MAKS) : 0, naik = top > q.p.top;
      await DB.prepare('UPDATE pemain SET data=?,tp=?,top=?,mobil=?,rute=?,diubah=? WHERE nama=?')
        .bind(JSON.stringify(d.data), bulat(d.data.tp, 1e9), naik ? top : q.p.top, naik ? d.mobil : q.p.mobil, naik ? bulat(d.rute, 4) : q.p.rute, kini, q.p.nama).run();
      return jawab({ ok: 1 });
    }
    if (aksi === 'hapus') {
      const q = await periksa(DB, d.nama, d.kode);
      if (q.e) return jawab({ e: q.e }, q.s);
      await DB.prepare('DELETE FROM pemain WHERE nama=?').bind(q.p.nama).run();
      return jawab({ ok: 1 });
    }
    return jawab({ e: 'Nggak ada.' }, 404);
  } catch (e) { return jawab({ e: 'Lagi error. Coba lagi.' }, e instanceof SyntaxError ? 400 : 500); }
}
