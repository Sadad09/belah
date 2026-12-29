# belah

**Belah belah Jakarta**: sehari jadi starboy Jakarta. Game satir 3D nerobos macet pakai strobo dan sirine. Main di browser, bisa di HP dan laptop.

## Cara jalanin

Game ini harus dibuka lewat server, nggak bisa klik dua kali `index.html`. Di folder ini, jalanin:

```
python3 -m http.server 8000
```

Terus buka `http://localhost:8000`. Butuh internet buat ngambil three.js dan font.

## Isi

- `index.html`: seluruh kode game
- `a/`: model mobil, tekstur, suara, dan data peta
- `functions/api/[aksi].js`: server akun, checkpoint, dan papan skor. Jalan di Cloudflare Pages, datanya di D1 (binding `DB`, database `belah`)

- `uji.html`: versi yang lagi diuji, cuma kebuka buat admin di situsnya
- `skema.sql`: tabel tambahan buat halaman admin

Tanpa server itu gamenya tetap jalan, skornya cuma kesimpen di perangkat masing-masing.

## Lisensi

- Data peta `a/peta.json`: © OpenStreetMap contributors, ODbL 1.0. Lihat `a/LISENSI-PETA.txt`.
- Font MAMPUS: lihat `a/LISENSI-FONT-MAMPUS.txt`.
- Foto langit dan sebagian tekstur: Poly Haven dan ambientCG, CC0.
- Model kendaraan dan suara kiriman: izinnya belum dicek.

Di jalan beneran, strobo dan sirine cuma buat yang berhak.
