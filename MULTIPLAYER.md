# Multiplayer Online (IMPOSSIBLE REMI)

## Keputusan
- Ruang pribadi (kode + sandi opsional) **dan** cari lawan otomatis. Maks. 4 kursi; sisa kursi diisi bot.
- Timer: tarik/makan 30 dtk, buang 30 dtk, cabut 30 dtk (`DEFAULTS.timers` di `src/engine.js`). Waktu habis = aksi otomatis; 2 timeout beruntun = autopilot.
- **Game ditinggalkan:** tanpa aktivitas 10 menit game dibatalkan (pemain dibebaskan); lobi menganggur 30 menit dihapus.
- Akun: **Supabase Auth** (email + sandi, konfirmasi email). Kolom `chips` ada di profil (0) untuk sistem chip nanti.
- Hosting: Vercel (situs + API) + Supabase (Auth, Postgres, Realtime).

## Arsitektur
```
Klien (Vite) --supabase-js--> Supabase Auth (login email)
     |  fetch + Bearer JWT                      ^ notifikasi versi (Broadcast, room:KODE)
     v                                          |
Vercel Function api/index.js -> server/handler.js -> server/rooms.js -> src/engine.js (aturan: rules.js, bot: bot.js)
                                     |                      |
                              verifikasi JWT lokal    Supabase Postgres (tabel kv, lewat service key)
```
- **Server otoritatif**: klien hanya mengirim niat; `engine.js` memvalidasi. `viewFor` tidak memuat tumpukan, tangan lawan, atau isi kartu cabutan; event privat per kursi.
- **Push + cadangan**: setiap perubahan ruang memicu notifikasi Broadcast (fire-and-forget, timeout 200 ms — tidak ditunggu di jalur aksi); klien memanggil `sync`. Saat realtime hidup, klien TIDAK polling berkala: sync hanya dipicu broadcast, batas waktu giliran, atau watchdog 15 dtk (jaga-jaga bila ada broadcast yang hilang). Saat realtime mati, polling 1,2 dtk (0,8 dtk saat giliran sendiri) adalah satu-satunya transport. Pewaktu klien bangun tepat setelah batas waktu giliran (server menegakkan timer saat `sync`). `sync` tanpa perubahan = 1 pembacaan database dan balasan delta (`unchanged: true`, tanpa view penuh) bila klien sudah punya semua event (`since >= seq`); klien tanpa `since` tetap mendapat view penuh.
- **Kunci per ruang** lewat fungsi SQL `kv_setnx` mencegah dua aksi bersamaan merusak state. Aksi game-over membebaskan pemain secara paralel (`setActiveMany`); belum ada RPC gabungan tanpa migrasi DB, jadi per aksi masih get+set per kunci — tapi notifikasi tidak lagi ditunggu dan tidak ada lagi pembacaan ganda yang tidak perlu di jalur cepat `sync`.
- **Render hemat**: klien melewati pemetaan ulang + render meja 3D bila `seq` sync sama dengan yang terakhir diterapkan; sprite pemain hanya digambar ulang bila isinya berubah; interval timer 250 ms hanya menulis DOM saat detik yang tampil berubah. Selama aksi dikirim, input tidak dibekukan — hanya pengiriman ganda untuk aksi yang sama yang dicegah (`pending`).
- **Pacing gerakan bot**: server menjalankan giliran bot tanpa jeda di dalam satu `tick()`, jadi satu sync bisa membawa beberapa gerakan bot sekaligus. Supaya tidak muncul serentak, klien menahan tampilan meja di keadaan lama saat sync membawa gerakan bot, menyimpan view akhir di `ONLINE.pendingFinal`, lalu melangkahkan satu gerakan bot tiap 1500 ms di `pumpBotFx()` lewat `applyEventStep()` — lebih lambat dari jeda bot offline (1000/1100 ms) supaya terasa seperti main beneran. Tiap langkah menerapkan perubahan tampilannya sendiri sebelum render: draw = tumpukan -1 dan tangan bot +1 kartu pengganti tertutup (kartu asli tidak pernah ditampilkan); eat = kartu yang diambil keluar dari pool; meld = tangan bot berkurang sejumlah kartu seri dikurangi kartu hasil eat, seri masuk ke melds; discard = tangan -1, pool + kartu, dan kartu buangan diterbangkan dari kursi bot ke pool (mesh dibuat di titik awal `spawnHint` lalu di-lerp ke pool); pluck = tangan -1, kartu colok +1. Tiap langkah juga memainkan suara, baris log, dan skor melayang. Gerakan sendiri (tarik/buang/seri/makan) langsung diterapkan + dimainkan tanpa antrean, begitu juga remi, ronde baru, dan akhir ronde. Begitu antrean habis, view akhir diterapkan utuh supaya tidak ada selisih, lalu giliran pemain bisa langsung dimainkan. Sync baru yang datang saat antrean belum habis menempel di antrean yang sama dan mengganti `pendingFinal` dengan view terbarunya (tanpa pengulangan, dedup tetap lewat `seq`); ronde baru membuang sisa antrean ronde lama; baris status menampilkan "menunggu <nama bot>" selama antrean berjalan, lalu kembali ke pesan giliran yang benar. Satu ronde 3 bot kini terlihat sebagai ~5–9 detik permainan berurutan, bukan satu lompatan.
- **Kunci per ruang** lewat fungsi SQL `kv_setnx` mencegah dua aksi bersamaan merusak state.
- Tanpa Supabase, server/klien otomatis memakai mode lokal (pengembangan).

## API (JSON; token di `Authorization: Bearer ...`)
| Metode & jalur | Fungsi |
|---|---|
| GET /api/me, POST /api/profile, GET /api/avatar?uid= | profil (dibuat otomatis saat pertama masuk) |
| POST /api/match `{target, level}` | cari lawan otomatis |
| POST /api/rooms `{target, level, password?}` | buat ruang pribadi |
| POST /api/rooms/join `{code, password?}` | masuk ruang |
| POST /api/rooms/start `{code}` | host memulai (isi bot) |
| GET /api/rooms/sync | lobi + tampilan game + event baru |
| POST /api/rooms/action `{code, action}` | `draw`, `eat{k,sel}`, `meld{cards}`, `discard{id}`, `close`, `pluck{index}`, `ready` |
| POST /api/rooms/leave | keluar (kursi diambil bot) |
| POST /api/register, /api/login | hanya mode lokal (di mode Supabase: 404 `use_supabase_auth`) |

## Batasan
1. **Vercel Functions tidak mendukung WebSocket**; realtime memakai notifikasi + sync. Jika perlu lebih cepat, pindahkan lapisan transport ke server WebSocket tanpa mengubah `engine.js`/`rooms.js`.
2. **Biaya**: tiap perubahan = 1 notifikasi + beberapa panggilan database per pemain. Periksa kuota Vercel dan Supabase sebelum dibuka untuk umum.
3. **Chip & hukum**: jika chip bisa dibeli atau diuangkan, itu bisa masuk regulasi perjudian di banyak negara. Mulai dengan chip virtual yang tidak dapat diuangkan. Saldo harus disimpan di buku besar (ledger) yang hanya bisa diubah server (tabel baru + fungsi SQL), bukan di `kv`.
4. Belum ada: pembatas laju untuk sync/action, chat, peringkat, pelaporan, verifikasi bahwa `sync` dari akun yang sudah dihapus ditolak sebelum token habis.

## Status tahap
- T0 selesai: mesin + tes. T1 selesai (belum diuji di browser/Supabase sungguhan): login, lobi, ruang, game online.
- T2: deploy + uji beban. T3: chat/emote, peringkat, chip (ledger). T4: Android (PWA + Capacitor).
