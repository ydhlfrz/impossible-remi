# Deploy ke Vercel (repo GitHub: impossible-remi)

> Penting: bagian ini **belum diuji di Vercel/Upstash sungguhan** (lingkungan pengembangan tidak punya akses jaringan). Logikanya sudah diuji penuh dengan penyimpanan tiruan; konfigurasi platform di bawah perlu Anda verifikasi saat deploy pertama.

## 1. Repo
```
git init && git add . && git commit -m "IMPOSSIBLE REMI"
git remote add origin https://github.com/<akun-anda>/impossible-remi.git
git push -u origin main
```

## 2. Supabase (wajib)
Status game dan login disimpan di Supabase karena fungsi Vercel tidak berbagi memori. Ikuti **SUPABASE.md** (proyek, login email, `supabase/schema.sql`, kunci). Alternatif tanpa Supabase Auth: Upstash Redis (`UPSTASH_REDIS_REST_URL`/`..._TOKEN`) + mode akun lokal, hanya untuk uji coba.

## 3. Vercel
1. Import repo di Vercel (framework: Vite; build `npm run build`, output `dist`).
2. Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (+ `SUPABASE_JWT_SECRET` untuk proyek lama). Lihat `.env.example`. **Service key tidak boleh berawalan `VITE_`.**
3. `vercel.json` mengarahkan semua `/api/*` ke satu fungsi (`api/index.js`) agar tidak menghabiskan batas jumlah fungsi.

## 4. Pengembangan lokal
```
npm install
npm run dev:api     # API di :8787 (MemoryStore; data hilang saat dimatikan)
npm run dev         # Vite di :5173, /api diteruskan ke :8787
npm test            # semua tes (aturan, tata letak, bahasa, mesin, server, SDK)
```

## 5. Daftar periksa setelah deploy pertama
- `GET /api/health` -> `{"ok":true}` (membuktikan rewrite ke fungsi benar).
- Daftar, login, buat ruang, mulai: pastikan state bertahan antar permintaan (bukti Redis terhubung).
- Pantau penggunaan fungsi dan perintah Redis saat beberapa pemain polling.

## 6. Fly.io (server tunggal, tanpa cold start)
Alternatif dari Vercel: satu mesin Fly yang nyala terus, menjalankan `server/fly.mjs`
(statis `dist/` + `/api/*` lewat `server/handler.js` yang sama). Alasan pindah: fungsi
Vercel yang dingin menambah 0,5–2 detik tiap aksi; mesin Fly yang nyala terus
menghilangkan cold start itu. **Kode game tidak berubah** — `engine.js`/`rooms.js` sama.

Prasyarat: akun Fly.io + repo ini di GitHub (branch `main`). Di dashboard Fly pilih
**Launch from GitHub**, repo `ydhlfrz/impossible-remi`, branch `main`.

Pengaturan di form (sesuai `fly.toml` yang sudah ada di repo):
- **Region: `sin` (Singapore)** — paling dekat dengan Indonesia. Jangan pakai `iad`
  (Virginia) yang muncul sebagai default di form.
- **Machine: shared-cpu-1x, 512 MB** (256 MB terlalu mepet buat Node).
- **auto_stop_machines: off, min_machines_running: 1** — mesin harus tetap nyala;
  kalau mesin mati, room di memori hilang dan cold start balik lagi.

Secret (jangan taruh di `fly.toml`; isi lewat `fly secrets set ...` atau dashboard Fly):
- `SUPABASE_URL` dan `SUPABASE_SERVICE_KEY` (wajib — tanpa ini store jatuh ke
  MemoryStore dan room hilang saat mesin restart).
- `SUPABASE_JWT_SECRET` hanya untuk proyek Supabase lama (JWT HS256).

Build Arguments (wajib — dibakar ke bundle JS saat build, sama nilainya dengan env
Vercel): `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. **Kalau ini kosong,
aplikasi di browser jatuh ke mode akun lokal sementara server pakai Supabase Auth,
sehingga login gagal.**

Cek setelah deploy:
```bash
fly logs          # lihat log server
curl https://impossible-remi.fly.dev/api/health   # -> {"ok":true}
```
Lalu buka URL Fly, login, main 2 pemain, dan periksa latensi aksi.
