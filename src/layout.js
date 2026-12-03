// Rumus tata letak kartu (murni, bisa diuji). Satuan = satuan dunia 3D.
export const DECK_X = -3.6;
// hand = skala kartu di tangan Anda, pool = kartu di tengah meja, meld = kartu seri
export const CARD_SIZES = [
  { name: 'S', hand: 1.15, pool: 1.0, meld: 0.7 },
  { name: 'M', hand: 1.45, pool: 1.25, meld: 0.85 },
  { name: 'L', hand: 1.75, pool: 1.5, meld: 1.0 }
];
// Meja menyesuaikan lebar layar: setengah lebar luar meja (termasuk rel), posisi kursi samping, dan posisi tumpukan.
export const tableHalfW = aspect => Math.min(17.5, Math.max(12.5, 8.9 * aspect - 0.7));
export const seatX = hw => hw - 5.3;
export const deckX = hw => -Math.min(5.2, 3.6 + (hw - 12.5) * 0.45);
// kartu seri milik bot ditampilkan lebih kecil daripada milik Anda
export const BOT_MELD_K = 0.62;
// wf = lebar kartu relatif terhadap bawaan (1.05). Pool dimulai di sebelah tumpukan dan berakhir sebelum kolom seri bot.
export function poolLayout(sz, wf, st, dx = DECK_X, sx = 7.2) {
  const pw = 1.05 * wf * sz.pool;
  const x0 = dx + pw + 0.2;
  const xEnd = sx - 1.9 - 0.2 - 0.725 * sz.meld * BOT_MELD_K - pw / 2;
  const psp = Math.min(0.5 * wf * sz.pool, (xEnd - x0) / Math.max(st - 1, 1));
  return { x0, xEnd, psp, pw };
}
export const handSpacing = (n, wf, sz) => Math.min(1.25 * wf * (sz.hand / 1.15), 9.8 / Math.max(n - 1, 1));
export const meldStep = (wf, sz) => 0.35 * wf * (sz.meld / 0.7);
// Setengah tinggi dunia yang harus terlihat agar meja terbaca (dipakai fit()).
// Portrait: bingkai lebar dunia tetap (~12,4) supaya pool & tumpukan tetap
// besar dan bisa disentuh — sisi meja terpotong, tapi skor/jumlah kartu lawan
// tetap ada di HUD atas. Landscape: seluruh meja muat seperti dulu.
export const fitNeed = (aspect, hw) => aspect < 1 ? 6.2 / aspect : Math.max(8.9, (hw + 0.7) / aspect);
// Urutan kartu tangan: per suit lalu rank (sama seperti tangan 3D).
export const sortHand = h => [...h].sort((a, b) => a.s - b.s || a.r - b.r);
// Titik terdekat dalam radius (piksel layar) — toleransi sentuh di layar kecil:
// sentuhan yang meleset sedikit dari kartu tetap kena kartu terdekat.
export const nearestWithin = (pts, x, y, maxD) => {
  let best = null, bd = maxD * maxD;
  for (const p of pts) {
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d <= bd) { bd = d; best = p; }
  }
  return best;
};

// ---------- timer giliran: cincin di sekeliling avatar ----------
// Cincin SVG r=20 (viewBox 44x44): keliling dipakai untuk stroke-dashoffset.
export const RING_C = 2 * Math.PI * 20;
// Sisa waktu 0..1 dari total durasi fase (ms).
export const timerFrac = (remMs, totalMs) => totalMs > 0 ? Math.max(0, Math.min(1, remMs / totalMs)) : 0;
// Warna cincin: hijau (120) saat penuh -> kuning (60) -> merah (0) saat habis.
export const timerHue = frac => Math.round(120 * Math.max(0, Math.min(1, frac)));
export const timerColor = frac => `hsl(${timerHue(frac)}, 90%, 55%)`;
