import { DECK_X, CARD_SIZES, BOT_MELD_K, tableHalfW, seatX, deckX, poolLayout, handSpacing, meldStep, fitNeed, sortHand, nearestWithin, RING_C, timerFrac, timerHue, timerColor } from '../src/layout.js';
let n = 0, bad = 0;
const ok = (name, cond) => { n++; if (!cond) { bad++; console.log('GAGAL:', name); } };
// lebar meja mengikuti rasio layar, dengan batas
ok('layar sempit -> meja minimum', tableHalfW(1.2) === 12.5);
ok('layar 16:9 -> meja melebar', tableHalfW(16 / 9) > 14.5);
ok('layar ultra lebar -> dibatasi', tableHalfW(3) === 17.5);
ok('lebar meja naik monoton', tableHalfW(1.4) <= tableHalfW(1.7) && tableHalfW(1.7) <= tableHalfW(2.0));
for (const hw of [12.5, 13.75, 15, 16.25, 17.5]) {
  const sx = seatX(hw), dx = deckX(hw);
  const felt = hw - 1.6;
  ok(`hw=${hw}: label kursi samping masih di atas felt`, sx + 1.4 + 1.35 <= felt);
  ok(`hw=${hw}: area kartu cabutan bot masih di atas felt`, sx + 1.7 + 0.4 <= felt);
  ok(`hw=${hw}: tumpukan di dalam meja dan tidak menabrak kursi`, dx - 1.0 > -(sx - 1.9) + 0.3);
  for (const sz of CARD_SIZES) for (const wf of [0.65, 0.8, 1.0]) {
    const tag = `hw=${hw} ${sz.name} wf=${wf}`;
    for (let st = 1; st <= 12; st++) {
      const { x0, psp, pw } = poolLayout(sz, wf, st, dx, sx);
      ok(`${tag} st=${st}: pool tidak menabrak tumpukan`, x0 - pw / 2 >= dx + pw / 2 + 0.19);
      ok(`${tag} st=${st}: pool tidak menabrak kolom seri bot`, x0 + (st - 1) * psp + pw / 2 <= sx - 1.9 - 0.2 - 0.725 * sz.meld * BOT_MELD_K + 0.001);
      ok(`${tag} st=${st}: sudut kartu pool terlihat`, st === 1 || psp >= 0.28);
    }
    for (let hn = 1; hn <= 9; hn++) {
      const ext = ((hn - 1) * handSpacing(hn, wf, sz)) / 2 + (1.05 * wf * sz.hand) / 2;
      ok(`${tag} tangan ${hn} kartu muat (<= 6.0)`, ext <= 6.0);
    }
    ok(`${tag} tinggi kartu tangan muat di meja`, 5.0 + (1.45 * sz.hand) / 2 <= 7.4);
    ok(`${tag} seri bot lebih kecil dari seri Anda`, sz.meld * BOT_MELD_K < sz.meld);
    ok(`${tag} langkah seri positif`, meldStep(wf, { meld: sz.meld * BOT_MELD_K }) > 0);
  }
}
ok('ukuran L >= 1.5x kartu tangan semula', CARD_SIZES[2].hand / 1.15 >= 1.5);
// ---- fit kamera mobile (fitNeed) ----
ok('portrait: lebar dunia yang terlihat tetap ~12,4', Math.abs(fitNeed(0.5, 12.5) * 0.5 * 2 - 12.4) < 0.01);
ok('portrait 390x844: pool (lebar ~8) muat dengan lega', fitNeed(390 / 718, 12.5) * (390 / 718) >= 6);
ok('landscape tetap muat seluruh meja', fitNeed(16 / 9, 15) === 8.9);
ok('landscape sempit: meja jadi penentu', fitNeed(1.2, 12.5) === 11);
ok('fitNeed monoton terhadap aspect', fitNeed(0.5, 12.5) > fitNeed(1.5, 12.5));
// ---- urutan tangan (sortHand) ----
{ const h = [{ s: 3, r: 5 }, { s: 0, r: 13 }, { s: 0, r: 2 }, { s: 3, r: 2 }];
  ok('sortHand: per suit lalu rank', JSON.stringify(sortHand(h)) === JSON.stringify([{ s: 0, r: 2 }, { s: 0, r: 13 }, { s: 3, r: 2 }, { s: 3, r: 5 }]));
  ok('sortHand tidak mengubah aslinya', h[0].r === 5); }
// ---- toleransi sentuh (nearestWithin) ----
{ const pts = [{ x: 10, y: 10, u: 'a' }, { x: 50, y: 10, u: 'b' }];
  ok('nearestWithin: titik terdekat dalam radius', nearestWithin(pts, 12, 12, 34).u === 'a');
  ok('nearestWithin: di luar radius -> null', nearestWithin(pts, 100, 100, 34) === null);
  ok('nearestWithin: radius 0 hanya titik persis', nearestWithin(pts, 10, 10, 0).u === 'a'); }
// ---- timer giliran (cincin avatar) ----
ok('RING_C = keliling r=20', Math.abs(RING_C - 2 * Math.PI * 20) < 0.001);
ok('timerFrac: setengah waktu', timerFrac(15000, 30000) === 0.5);
ok('timerFrac: habis -> 0', timerFrac(0, 30000) === 0);
ok('timerFrac: lewat batas dijepit ke 0', timerFrac(-5000, 30000) === 0);
ok('timerFrac: penuh -> 1', timerFrac(30000, 30000) === 1);
ok('timerFrac: total 0 -> 0', timerFrac(1000, 0) === 0);
ok('timerHue: penuh = hijau 120', timerHue(1) === 120);
ok('timerHue: setengah = kuning 60', timerHue(0.5) === 60);
ok('timerHue: habis = merah 0', timerHue(0) === 0);
ok('timerHue: makin habis makin merah', timerHue(0.8) > timerHue(0.5) && timerHue(0.5) > timerHue(0.2));
ok('timerColor: hijau di awal', timerColor(1) === 'hsl(120, 90%, 55%)');
ok('timerColor: merah di akhir', timerColor(0) === 'hsl(0, 90%, 55%)');
console.log(`${n - bad}/${n} tes tata letak lulus`);
process.exit(bad ? 1 : 0);
