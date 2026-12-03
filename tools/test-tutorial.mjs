// Tes tutorial interaktif: deck rigged + mesin langkah (murni, tanpa DOM).
import { arrangeTutorialDeck, TUTORIAL_HAND, TUTORIAL_DRAW, tutorialNextStep } from '../src/tutorial.js';
import { melds } from '../src/rules.js';
let bad = 0, n = 0;
const ok = (name, got, want) => { n++; const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log('GAGAL:', name, '| dapat', g, '| harusnya', w); } };
const key = c => c.s + ':' + c.r;
// Bangun 52 kartu seperti mk() (id berurutan, s 0-3 x r 1-13).
const all = [];
for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) all.push({ s, r, id: s * 13 + (r - 1) });
// Shuffle deterministik (balik) supaya hasil tes stabil.
const rev = a => { a.reverse(); return a; };

// (a) deck rigged: 7 pertama = tangan tutorial, terakhir = kartu tarikan
const deck = arrangeTutorialDeck([...all], rev);
ok('deck 52 kartu', deck.length, 52);
ok('tangan P[0] persis rigged', deck.slice(0, 7).map(key), TUTORIAL_HAND.map(key));
ok('kartu tarikan rigged di ujung deck (di-pop saat draw)', key(deck[deck.length - 1]), key(TUTORIAL_DRAW));
ok('semua kartu unik (tidak ada yang hilang/ganda)', new Set(deck.map(key)).size, 52);
ok('bot dapat 21 kartu berikutnya dari sisa acak', deck.slice(7, 28).length, 21);

// (b) kartu tarikan tidak membentuk seri dengan tangan sisa
const run = TUTORIAL_HAND.slice(0, 3);
const rest = TUTORIAL_HAND.slice(3);
ok('tangan rigged cuma punya 1 seri (run 3-4-5 hati)', melds(TUTORIAL_HAND).length, 1);
ok('tangan rigged tidak punya seri lain', melds(TUTORIAL_HAND).map(m => m.map(key).join(',')).join('|'), '1:3,1:4,1:5');
ok('tangan sisa tanpa seri', melds(rest).length, 0);
ok('kartu tarikan tidak membentuk seri dengan tangan sisa', melds([...rest, TUTORIAL_DRAW]).length, 0);
ok('kartu tarikan tidak membentuk seri baru dengan tangan penuh', melds([...TUTORIAL_HAND, TUTORIAL_DRAW]).length, 1);

// (c) mesin langkah maju pada kondisi yang benar
const S = (phase, cur, meldsN) => ({ phase, cur, melds: meldsN });
ok('langkah 0 diam (tunggu tombol Mulai)', tutorialNextStep(0, S('draw', 0, 0)), 0);
ok('langkah 1: belum meld -> diam', tutorialNextStep(1, S('draw', 0, 0)), 1);
ok('langkah 1: belum meld saat deal -> diam', tutorialNextStep(1, S('deal', 0, 0)), 1);
ok('langkah 1: meld jadi -> ke tarik', tutorialNextStep(1, S('draw', 0, 1)), 2);
ok('langkah 1: meld jadi saat discard -> ke buang', tutorialNextStep(1, S('discard', 0, 1)), 3);
ok('langkah 1: tarik dulu tanpa meld -> ke buang', tutorialNextStep(1, S('discard', 0, 0)), 3);
ok('langkah 2: belum tarik -> diam', tutorialNextStep(2, S('draw', 0, 1)), 2);
ok('langkah 2: sudah tarik -> ke buang', tutorialNextStep(2, S('discard', 0, 1)), 3);
ok('langkah 3: belum buang -> diam', tutorialNextStep(3, S('discard', 0, 1)), 3);
ok('langkah 3: giliran pindah ke bot -> penutup', tutorialNextStep(3, S('discard', 1, 1)), 4);
ok('langkah 3: fase berubah -> penutup', tutorialNextStep(3, S('draw', 0, 1)), 4);
ok('langkah 4 diam (tunggu tombol Selesai)', tutorialNextStep(4, S('draw', 1, 1)), 4);

console.log(`${n - bad}/${n} tes tutorial lulus`);
process.exit(bad ? 1 : 0);
