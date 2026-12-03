// Tutorial interaktif terpandu (mode offline).
// Satu file: deck rigged, mesin langkah, overlay + highlight.
// main.js hanya menyediakan bridge (state game + posisi tumpukan).
import { melds, val } from './rules.js';
import { tr } from './i18n.js';

// ---- Deck rigged (deterministik) ----
// Tangan pertama pemain: satu run 3-4-5 hati + 4 kartu mati.
export const TUTORIAL_HAND = [
  { s: 1, r: 3 }, { s: 1, r: 4 }, { s: 1, r: 5 },
  { s: 0, r: 9 }, { s: 2, r: 11 }, { s: 3, r: 2 }, { s: 0, r: 7 },
];
// Kartu yang akan ditarik (elemen TERAKHIR deck, di-pop saat draw):
// mati terhadap tangan sisa [9♠, J♦, 2♣, 7♠] — tidak membentuk seri,
// jadi prompt meld.drawn tidak muncul di langkah tarik.
export const TUTORIAL_DRAW = { s: 2, r: 6 }; // 6♦
const RUN_CARDS = TUTORIAL_HAND.slice(0, 3);

const keyOf = c => c.s * 13 + c.r;

// Susun ulang deck 52 kartu: 7 pertama = tangan tutorial, terakhir =
// kartu tarikan rigged, sisanya di-shuffle. Mengembalikan array baru.
// Bila ada kartu yang hilang (seharusnya tidak terjadi), kembalikan
// deck acak biasa supaya game tetap jalan.
export function arrangeTutorialDeck(allCards, shuffle) {
  const want = new Map(TUTORIAL_HAND.map(c => [keyOf(c), c]));
  const drawKey = keyOf(TUTORIAL_DRAW);
  const hand = [], rest = [];
  let drawCard = null;
  for (const c of allCards) {
    const k = keyOf(c);
    if (k === drawKey) drawCard = c;
    else if (want.has(k)) hand.push(c);
    else rest.push(c);
  }
  if (hand.length !== 7 || !drawCard || rest.length !== 44) return shuffle([...allCards]);
  hand.sort((a, b) => TUTORIAL_HAND.findIndex(h => keyOf(h) === keyOf(a)) - TUTORIAL_HAND.findIndex(h => keyOf(h) === keyOf(b)));
  shuffle(rest);
  return [...hand, ...rest, drawCard];
}

// ---- Mesin langkah (murni, bisa diuji tanpa DOM) ----
// st: { phase, cur, melds } (melds = jumlah seri P[0]).
// Mengembalikan indeks langkah berikutnya (atau langkah yang sama = diam).
// Langkah 0 (intro) dan 4 (penutup) hanya maju lewat tombol, jadi diam di sini.
export function tutorialNextStep(step, st) {
  switch (step) {
    case 1:
      if (st.melds >= 1) return st.phase === 'discard' ? 3 : 2;
      if (st.phase === 'discard') return 3; // tarik dulu tanpa meld: lewati langkah tarik
      return 1;
    case 2:
      return st.phase === 'discard' ? 3 : 2;
    case 3:
      return (st.cur !== 0 || st.phase !== 'discard') ? 4 : 3;
    default:
      return step;
  }
}

// Kartu yang disarankan dibuang: kartu mati bernilai paling kecil.
function suggestDiscard(hand) {
  const inMeld = new Set(melds(hand).flat());
  const dead = hand.filter(c => !inMeld.has(c));
  const pool = dead.length ? dead : hand;
  return [...pool].sort((a, b) => (val(a) - val(b)) || (a.r - b.r))[0] || null;
}

// ---- Overlay + highlight (DOM) ----
const STEPS = [
  { text: 'tut.0', action: 'start' },      // 0 intro
  { text: 'tut.1', highlight: 'run' },     // 1 meld
  { text: 'tut.2', highlight: 'deck' },    // 2 tarik
  { text: 'tut.3', highlight: 'discard' }, // 3 buang
  { text: 'tut.4', action: 'finish' },     // 4 penutup
];

let bridge = null;
let timer = null;
let step = -1;
let active = false;
let bubble = null;
let ringEl = null;
let discardTarget = null;

export function isTutorialActive() { return active; }

function ensureDom() {
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.id = 'tutBubble';
    bubble.innerHTML = `<div class="tut-card"><p id="tutText"></p><div class="tut-btns"><button id="tutActionBtn"></button><button id="tutSkipBtn"></button></div></div>`;
    document.body.appendChild(bubble);
    bubble.querySelector('#tutSkipBtn').onclick = () => endTutorial();
    bubble.querySelector('#tutActionBtn').onclick = () => {
      if (step === 0) renderStep(1);
      else if (step === 4) endTutorial();
    };
  }
  if (!ringEl) {
    ringEl = document.createElement('div');
    ringEl.id = 'tutRing';
    document.body.appendChild(ringEl);
  }
}

function renderStep(i) {
  step = i;
  const st = STEPS[i];
  bubble.querySelector('#tutText').textContent = tr(st.text, { meld: tr('btn.doMeld'), discard: tr('btn.discard') });
  const actionBtn = bubble.querySelector('#tutActionBtn');
  const skipBtn = bubble.querySelector('#tutSkipBtn');
  skipBtn.textContent = tr('tut.skip');
  if (st.action === 'start') {
    actionBtn.style.display = '';
    actionBtn.textContent = tr('tut.start');
  } else if (st.action === 'finish') {
    actionBtn.style.display = '';
    actionBtn.textContent = tr('tut.finish');
  } else {
    actionBtn.style.display = 'none';
  }
  // Siapkan target highlight langkah buang (tangan setelah tarik).
  if (i === 3) {
    const s = bridge.getState();
    discardTarget = suggestDiscard(s.P[0].hand);
  } else discardTarget = null;
  applyHighlight();
}

function applyHighlight() {
  if (!bridge || !active) return;
  // Glow kartu strip (DOM): hapus dulu, lalu pasang ke target langkah.
  // Strip dibangun ulang tiap render, jadi dipasang ulang tiap tick.
  document.querySelectorAll('.hs-card.tut-glow').forEach(el => el.classList.remove('tut-glow'));
  const s = bridge.getState();
  let targets = [];
  if (step === 1) {
    targets = RUN_CARDS.map(rc => s.P[0].hand.find(c => c.s === rc.s && c.r === rc.r)).filter(Boolean);
  } else if (step === 3 && discardTarget) {
    const c = s.P[0].hand.find(x => x === discardTarget)
      || s.P[0].hand.find(x => x.s === discardTarget.s && x.r === discardTarget.r);
    if (c) targets = [c];
  }
  for (const c of targets) {
    const el = document.querySelector(`.hs-card[data-id="${c.id}"]`);
    if (el) el.classList.add('tut-glow');
  }
  // Cincin tumpukan (langkah tarik saja; pointer-events none, jadi tidak
  // menghalangi ketukan ke tumpukan).
  if (step === 2 && ringEl) {
    const p = bridge.deckScreenPos();
    ringEl.style.display = 'block';
    ringEl.style.left = p.x + 'px';
    ringEl.style.top = p.y + 'px';
  } else if (ringEl) ringEl.style.display = 'none';
}

function tick() {
  if (!active || !bridge) return;
  const s = bridge.getState();
  // Pengaman: game ditinggal / ronde selesai -> matikan tutorial bersih-bersih.
  if (s.phase === 'init' || s.phase === 'over' || s.ONLINE) { endTutorial(); return; }
  const next = tutorialNextStep(step, { phase: s.phase, cur: s.cur, melds: s.P[0].melds.length });
  if (next !== step) renderStep(next);
  else applyHighlight();
}

export function startTutorial(b) {
  if (active) endTutorial();
  bridge = b;
  active = true;
  step = -1;
  ensureDom();
  bubble.style.display = 'block';
  renderStep(0);
  timer = setInterval(tick, 300);
}

export function endTutorial() {
  if (!active) return;
  active = false;
  if (timer) { clearInterval(timer); timer = null; }
  document.querySelectorAll('.hs-card.tut-glow').forEach(el => el.classList.remove('tut-glow'));
  if (bubble) bubble.style.display = 'none';
  if (ringEl) ringEl.style.display = 'none';
  try { localStorage.setItem('remiTutorialDone', '1'); } catch (e) {}
  const b = bridge;
  bridge = null;
  if (b && b.onEnd) b.onEnd();
}
