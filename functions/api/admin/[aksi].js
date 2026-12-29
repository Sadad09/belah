import { jawab, sha, acak, olah, sama, ambil, taruh, kue, sesi, HARI } from '../../_sesi.js';
const TAHAP = [100, 500, 1000, 1500], UMUR = 7 * 86400;
const hariIni = (g = 0) => new Date(Date.now() + 7 * 36e5 - g * HARI).toISOString().slice(0, 10);
const log = (DB, isi) => DB.prepare('INSERT INTO log(t,isi) VALUES(?,?)').bind(Date.now(), isi);
const sandiOk = s => typeof s === 'string' && s.length >= 10 && s.length <= 200;

export async function onRequest({ request, env, params }) {
  const DB = env.DB, aksi = params.aksi, kini = Date.now();
  if (!DB) return jawab({ e: 'Penyimpanan belum siap.' }, 503);
  if (request.method !== 'POST') return jawab({ e: 'Nggak ada.' }, 404);
  try {
    const o = request.headers.get('origin');
    if (!o || new URL(o).host !== new URL(request.url).host) return jawab({ e: 'Nggak boleh dari sini.' }, 403);
    const isi = await request.text();
    if (isi.length > 8000) return jawab({ e: 'Kegedean.' }, 413);
    const d = JSON.parse(isi || '{}');

    if (aksi === 'masuk' || aksi === 'pasang') {
      // salah 8 kali dari jaringan yang sama = tunggu 15 menit
      const ip = await sha('belah-coba:' + (request.headers.get('cf-connecting-ip') || '-'));
      await DB.prepare('DELETE FROM coba WHERE t<?').bind(kini - 9e5).run();
      const c = await DB.prepare('SELECT COUNT(*) n,COALESCE(SUM(ip=?),0) s FROM coba').bind(ip).first();
      if (c.s >= 8 || c.n >= 200) return jawab({ e: 'Kebanyakan salah. Coba lagi 15 menit lagi.' }, 429);
      const gagal = async e => { await DB.prepare('INSERT INTO coba(ip,t) VALUES(?,?)').bind(ip, kini).run(); return jawab({ e }, 401); };
      const awal = [];
      if (aksi === 'pasang') {
        const [p, habis] = (await ambil(DB, 'pasang') || '').split(':');
        if (!p || +habis < kini || !sama(p, await sha(String(d.kunci || '')))) return gagal('Link bikin password ini salah atau udah kepakai.');
        if (!sandiOk(d.sandi)) return jawab({ e: 'Passwordnya minimal 10 karakter.' }, 400);
        // dihapus duluan, jadi link yang sama nggak bisa dipakai dua kali
        const x = await DB.prepare("DELETE FROM atur WHERE k='pasang' AND v=?").bind(p + ':' + habis).run();
        if (!x.meta.changes) return gagal('Link bikin password ini udah kepakai.');
        const g = acak(16);
        awal.push(taruh(DB, 'sandi', g + ':' + await olah(d.sandi, g)), DB.prepare('DELETE FROM sesi'), log(DB, 'Password dibuat'));
      } else {
        const [g, h] = (await ambil(DB, 'sandi') || '').split(':');
        if (!h) return jawab({ e: 'Password belum dibuat. Buka link bikin password dulu.' }, 409);
        if (!sama(h, await olah(String(d.sandi || '').slice(0, 200), g))) return gagal('Passwordnya salah.');
      }
      const t = acak(32);
      await DB.batch([...awal, DB.prepare('DELETE FROM sesi WHERE habis<?').bind(kini), DB.prepare('DELETE FROM coba WHERE ip=?').bind(ip), DB.prepare('INSERT INTO sesi(t,habis) VALUES(?,?)').bind(await sha(t), kini + UMUR * 1000)]);
      return jawab({ ok: 1 }, 200, { 'set-cookie': kue(t, UMUR) });
    }

    const s = await sesi(request, DB);
    if (!s) return jawab({ e: 'Masuk dulu.' }, 401);

    if (aksi === 'keluar') {
      await DB.prepare('DELETE FROM sesi WHERE t=?').bind(s).run();
      return jawab({ ok: 1 }, 200, { 'set-cookie': kue('', 0) });
    }
    if (aksi === 'sandi') {
      const [g, h] = (await ambil(DB, 'sandi') || '').split(':');
      if (!sama(h, await olah(String(d.lama || '').slice(0, 200), g))) return jawab({ e: 'Password lamanya salah.' }, 400);
      if (!sandiOk(d.baru)) return jawab({ e: 'Password baru minimal 10 karakter.' }, 400);
      const n = acak(16);
      await DB.batch([taruh(DB, 'sandi', n + ':' + await olah(d.baru, n)), DB.prepare('DELETE FROM sesi WHERE t<>?').bind(s), log(DB, 'Password diganti')]);
      return jawab({ ok: 1 });
    }
    if (aksi === 'ringkas') {
      const mulai = Date.parse(hariIni() + 'T00:00:00+07:00');
      const [a, b, c, l, k] = await DB.batch([
        DB.prepare('SELECT COUNT(*) semua,COALESCE(SUM(dibuat>=?),0) baru,COALESCE(SUM(diubah>=?),0) aktif FROM pemain').bind(mulai, mulai),
        DB.prepare('SELECT hari,buka,main FROM harian WHERE hari>=? ORDER BY hari').bind(hariIni(13)),
        DB.prepare("SELECT k,v FROM atur WHERE k IN('tahap','kabar')"),
        DB.prepare('SELECT t,isi FROM log ORDER BY t DESC LIMIT 12'),
        DB.prepare('SELECT id,t,isi,info,beres FROM catatan ORDER BY beres,t DESC LIMIT 100')]);
      const at = Object.fromEntries(c.results.map(q => [q.k, q.v])), hr = Object.fromEntries(b.results.map(q => [q.hari, q]));
      return jawab({ ...a.results[0], tahap: +at.tahap || 100, kabar: at.kabar || '', log: l.results, catatan: k.results, harian: [...Array(14)].map((_, i) => { const h = hariIni(13 - i); return { hari: h, buka: hr[h]?.buka || 0, main: hr[h]?.main || 0 }; }) });
    }
    if (aksi === 'atur') {
      if (d.tahap != null) {
        if (!TAHAP.includes(d.tahap)) return jawab({ e: 'Tahapnya nggak dikenal.' }, 400);
        await DB.batch([taruh(DB, 'tahap', d.tahap), log(DB, 'Tahap publik jadi ' + d.tahap)]);
      }
      if (d.kabar != null) {
        const t = String(d.kabar).replace(/\s+/g, ' ').trim().slice(0, 140);
        await DB.batch([taruh(DB, 'kabar', t), log(DB, t ? 'Pengumuman: ' + t : 'Pengumuman dihapus')]);
      }
      return jawab({ ok: 1 });
    }
    if (aksi === 'pemain') {
      const q = String(d.cari || '').slice(0, 14).replace(/[\\%_]/g, '\\$&');
      const r = await DB.prepare("SELECT nama,tp,top,mobil,rute,dibuat,diubah,sembunyi FROM pemain WHERE nama LIKE ? ESCAPE '\\' ORDER BY top DESC,diubah DESC LIMIT 50").bind('%' + q + '%').all();
      return jawab({ pemain: r.results });
    }
    if (aksi === 'ubah') {
      const n = String(d.nama || ''), S = { sembunyi: ['UPDATE pemain SET sembunyi=1 WHERE nama=?', 'Disembunyiin dari papan: '], tampil: ['UPDATE pemain SET sembunyi=0 WHERE nama=?', 'Ditampilin lagi: '], hapus: ['DELETE FROM pemain WHERE nama=?', 'Akun dihapus: '] }[d.buat];
      if (!S) return jawab({ e: 'Nggak ada.' }, 400);
      const r = await DB.prepare(S[0]).bind(n).run();
      if (!r.meta.changes) return jawab({ e: 'Pemainnya nggak ketemu.' }, 404);
      await log(DB, S[1] + n).run();
      return jawab({ ok: 1 });
    }
    if (aksi === 'catat') {
      const t = String(d.isi || '').trim().slice(0, 600);
      if (!t) return jawab({ e: 'Catatannya kosong.' }, 400);
      await DB.prepare('INSERT INTO catatan(t,isi,info) VALUES(?,?,?)').bind(kini, t, String(d.info || '').slice(0, 300)).run();
      return jawab({ ok: 1 });
    }
    if (aksi === 'beres') {
      await (d.hapus ? DB.prepare('DELETE FROM catatan WHERE id=?').bind(+d.id) : DB.prepare('UPDATE catatan SET beres=? WHERE id=?').bind(d.beres ? 1 : 0, +d.id)).run();
      return jawab({ ok: 1 });
    }
    return jawab({ e: 'Nggak ada.' }, 404);
  } catch (e) { return jawab({ e: 'Lagi error. Coba lagi.' }, e instanceof SyntaxError ? 400 : 500); }
}
