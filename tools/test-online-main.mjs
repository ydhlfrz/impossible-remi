// Menguji logika sambungan online di main.js: fungsi aslinya diekstrak dari sumber lalu dijalankan dengan pengganti (stub) DOM/3D.
import fs from 'fs';
import { mapView, eventToUi, PH, toLocal } from '../src/viewmap.js';
import { melds } from '../src/rules.js';
import { createGame, begin, act, viewFor, eventsFor, cardId, _test } from '../src/engine.js';
const src = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (name, got, want = true) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('GAGAL:', name, '| dapat', JSON.stringify(got), '| harusnya', JSON.stringify(want)); } };
function fnSrc(name) {
  let i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('fungsi tidak ada: ' + name);
  if (src.slice(i - 6, i) === 'async ') i -= 6;
  let d = 0, k = src.indexOf('{', i);
  for (;; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) break; }
  return src.slice(i, k + 1);
}
const constSrc = n2 => src.match(new RegExp('^const ' + n2 + ' = .*$', 'm'))[0];
const C = (s, r) => ({ s, r, id: cardId(s, r) });
const cfg = [0, 1, 2, 3].map(i => ({ uid: 'u' + i, name: 'P' + i, avatar: i }));
const mkGame = (seed = 5) => { const st = createGame({ seats: cfg, seed }); st.starter = 0; begin(st, 1000); return st; };

const make = () => new Function('mapView', 'eventToUi', 'melds', 'PH', 'toLocal', `
  let phase='init', cur=0, deck=[], pool=[], plk=[], TARGET=0, roundNo=0, revealCards=false, dealt=false, dealing=false, selectedHandCards=[], meldMode=false, anim=false, pending=false, hover=null, hoverPool=null, ONLINE=null, DX=5, pileTop=0.1;
  let lastMeldAskKey='', offKey='';
  const meldAskModal={style:{}};
  const P=[0,1,2,3].map(()=>({name:'',hand:[],melds:[],pluckedCards:[],score:0,done:false,remi:false,avatar:null,avatarImg:null}));
  const AVATARS=['a0','a1','a2','a3','a4','a5','a6','a7','a8','a9','a10','a11'];
  const rec={snd:[],log:[],pop:[],ban:[],msgs:[],anims:[],dealingAt:[],prompts:[],results:0,hidden:0,flight:[]};
  const spawnHint={}, cardCanon=new Map(), cache={};
  const timers=[]; const after=(ms,f)=>{timers.push({ms,f})};
  const stepTimers=()=>{const t=timers.shift(); if(t) t.f(); return timers.length};
  const drainTimers=()=>{let guard=0; while(timers.length && guard++<20) stepTimers();};
  const SND={play:n=>rec.snd.push(n)}, KNOWN=new Set(['online.err.invalid_eat','online.err.generic']), tr=(k,v)=>(KNOWN.has(k)?'«'+k+'»':k)+(v?JSON.stringify(v):'');
  const $=id=>({style:{},innerHTML:''});
  function logEv(i,t){rec.log.push([i,t])} function pop(t){rec.pop.push(t)} function banner(t){rec.ban.push(t)} function msg(t){rec.msgs.push(t)}
  function render(){rec.anims.push(anim);rec.dealingAt.push(dealing)} const W=l=>({x:l*10,z:l*10}), hasMeld=p=>p.melds.length>0, cs=c=>'c'+c.id;
  function promptMeldOption(p,text,yes,no){rec.prompts.push({text,yes})} function showOnlineResult(){rec.results++} function hideOnlineResult(){rec.hidden++}
  function resetEatSelection(){selectedHandCards=[];meldMode=false} function clearCards(){} function backToMenu(){} function applyProfile(){} function setPlayerCount(){}
  ${['canon', 'hintFor', 'isPlayPhase'].map(constSrc).join('\n')}
  ${['onlineStart', 'onlineMsg', 'onlineTurnBanner', 'playEventFx', 'applyEventStep', 'pumpBotFx', 'applyOnlineView', 'finishOnlineApply', 'onlineApply', 'onlineSend', 'retireUnseenMeshes', 'maybeAskMeld', 'askMeld'].map(fnSrc).join('\n')}
  return { P, rec, spawnHint, cache, retireUnseenMeshes, meldAskModal, stepTimers, drainTimers, timersLeft: () => timers.length, st: () => ({ phase, cur, deck, pool, plk, TARGET, roundNo, revealCards, dealt, dealing, anim, pending, ONLINE, selectedHandCards, meldMode }),
    setSel: v => { selectedHandCards = v; }, onlineStart, onlineApply, onlineSend };
`)(mapView, eventToUi, melds, PH, toLocal);

const fakeApi = (reply) => { const calls = []; return { calls, send: async a => { calls.push(a); return typeof reply === 'function' ? reply(a) : reply; }, avatar: async () => null, leave() {} }; };

// ---------- 1. pemetaan keadaan ----------
{ const st = mkGame(), g = make(), api = fakeApi({ ok: true });
  g.onlineStart({ code: 'ABC' }, api);
  ok('mulai online: fase "deal", ONLINE terisi', [g.st().phase, g.st().ONLINE.code], ['deal', 'ABC']);
  g.onlineApply({ view: viewFor(st, 2, 5000), events: [] });
  const s = g.st();
  ok('pemain sendiri (kursi 2) di indeks lokal 0 dengan tangan asli', [g.P[0].name, g.P[0].hand.map(c => c.id)], ['P2', st.seats[2].hand.map(c => c.id)]);
  ok('urutan lawan searah jarum jam', g.P.map(p => p.name), ['P2', 'P3', 'P0', 'P1']);
  ok('tangan lawan hanya kartu pengganti tertutup', g.P.slice(1).every(p => p.hand.length === 7 && p.hand.every(c => c.id >= 100)));
  ok('keadaan: target, ronde, tumpukan, siap dirender', [s.TARGET, s.roundNo, s.deck.length, s.dealt], [300, 1, st.deck.length, true]);
  ok('giliran kursi 0 = indeks lokal 2 untuk kursi 2', [s.cur, s.phase], [2, 'draw']);
  ok('ronde baru: animasi bagi kartu aktif saat render lalu dimatikan', [g.rec.dealingAt[0], s.dealing], [true, false]);
  const hidden = new Set(st.seats.flatMap((q, i) => (i === 2 ? [] : q.hand.map(c => c.id))).concat(st.deck.map(c => c.id)));
  ok('tidak ada id kartu tersembunyi di keadaan renderer', [...g.P.flatMap(p => p.hand), ...g.st().pool, ...g.st().deck].some(c => hidden.has(c.id)), false);
  ok('pesan giliran lawan: menunggu pemain', g.rec.msgs.at(-1), 'online.waiting{"name":"P0"}'); }

// ---------- 2. efek event: suara, log, titik awal animasi (bot dijeda berurutan) ----------
{ const st = mkGame(), g = make(); g.onlineStart({ code: 'A' }, fakeApi({ ok: true }));
  g.onlineApply({ view: viewFor(st, 1, 1), events: [] });
  const v = viewFor(st, 1, 2), c1 = C(0, 7);
  g.cache[c1.id] = { position: { set(x, y, z) { g.rec.flight.push([x, y, z]); } } };
  g.onlineApply({ view: v, events: [{ seq: 1, type: 'draw', seat: 3 }, { seq: 2, type: 'discard', seat: 3, card: c1 }, { seq: 3, type: 'meld', seat: 1, cards: [C(0, 3), C(0, 4), C(0, 5)], value: 15 }, { seq: 4, type: 'pluck', seat: 2, value: 50 }, { seq: 5, type: 'remi', seat: 2 }] });
  // Langsung: hanya event sendiri (meld kursi 1 = kita) & remi; gerakan bot pertama
  // (draw) dimainkan antrean, sisanya menunggu giliran antrean.
  ok('langsung: event sendiri + remi saja', g.rec.snd.filter(x => x !== 'turn'), ['meld', 'remi', 'draw']);
  ok('langsung: log & skor melayang event sendiri + remi saja', [g.rec.log.map(l => l[0]), g.rec.pop, g.rec.ban.length], [[0, 1, 2], ['+15'], 3]);
  ok('gerakan bot berikutnya masih antre', g.st().ONLINE.botFxQ.length, 2);
  g.drainTimers();
  ok('setelah antrean habis: semua suara berurutan', g.rec.snd.filter(x => x !== 'turn'), ['meld', 'remi', 'draw', 'discard', 'pluck']);
  ok('kartu buangan lawan muncul dari kursinya (kursi 3 -> lokal 2)', g.spawnHint[c1.id], { x: 20, z: 20 });
  ok('kartu buangan diterbangkan dari kursi bot ke pool', g.rec.flight, [[20, 0.1, 20]]);
  ok('buangan sendiri tidak diberi titik awal', (() => { const g2 = make(); g2.onlineStart({ code: 'A' }, fakeApi({})); g2.onlineApply({ view: viewFor(st, 1, 1), events: [{ seq: 1, type: 'discard', seat: 1, card: C(1, 9) }] }); return g2.spawnHint[C(1, 9).id] === undefined; })());
  ok('log memakai indeks lokal & kunci terjemahan', g.rec.log.map(l => l[0]), [0, 1, 2, 2, 1]);
  // 5 banner: giliran P0, REMI, giliran P3 (antrean), giliran P2 (antrean),
  // lalu giliran P0 lagi saat antrean habis — yang terakhir ini artefak tes:
  // view tes tidak pernah memajukan cur sementara kursi lain beraksi, di
  // server asli cur selalu maju mengikuti event.
  ok('skor melayang & banner REMI', [g.rec.pop, g.rec.ban.length], [['+15', '-50'], 5]);
  ok('banner giliran bot ikut muncul dari antrean (kursi 3)', g.rec.ban.includes('banner.turnOf{"name":"P3"}'), true);
  ok('banner pertama adalah banner giliran (bukan REMI)', g.rec.ban[0].startsWith('banner.turnOf'), true); }

// ---------- 3. akhir ronde ----------
{ const st = mkGame(9), g = make(); st.seats[0].melds = [[C(0, 3), C(0, 4), C(0, 5)]]; st.seats[0].hand = [C(2, 12)]; st.cur = 0; st.phase = 'discard';
  act(st, 0, { type: 'close' }, 3000);
  g.onlineStart({ code: 'A' }, fakeApi({})); g.onlineApply({ view: viewFor(st, 1, 3000), events: [] });
  ok('antar ronde: fase lokal "over", papan skor tampil, tangan terbuka', [g.st().phase, g.rec.results, g.st().revealCards], ['over', 1, true]);
  ok('papan skor tidak disembunyikan saat antar ronde', g.rec.hidden, 0); }

// ---------- 4. tawaran seri setelah menarik ----------
{ const st = mkGame(3), g = make(); st.seats[0].hand = [C(0, 3), C(0, 4), C(0, 5), C(1, 9), C(2, 12), C(3, 2), C(1, 6), C(2, 8)]; st.cur = 0; st.phase = 'discard';
  const api = fakeApi({ ok: true }); g.onlineStart({ code: 'A' }, api);
  g.onlineApply({ view: viewFor(st, 0, 1), events: [{ seq: 1, type: 'draw', seat: 0, own: { card: C(0, 5) } }] });
  ok('menarik kartu pembentuk seri: muncul tawaran', [g.rec.prompts.length, g.rec.prompts[0].text.startsWith('meld.drawn')], [1, true]);
  g.rec.prompts[0].yes(); await new Promise(r => setTimeout(r, 5));
  ok('menjawab "Ya" mengirim aksi meld dengan kartu yang benar', api.calls[0], { type: 'meld', cards: [C(0, 3).id, C(0, 4).id, C(0, 5).id] });
  const g2 = make(); g2.onlineStart({ code: 'A' }, fakeApi({}));
  g2.onlineApply({ view: viewFor(st, 0, 1), events: [{ seq: 1, type: 'draw', seat: 0, own: { card: C(2, 12) } }] });
  ok('kartu tarikan yang tidak membentuk seri: tanpa tawaran', g2.rec.prompts.length, 0);
  const g3 = make(); g3.onlineStart({ code: 'A' }, fakeApi({}));
  g3.onlineApply({ view: viewFor(st, 0, 1), events: [{ seq: 1, type: 'draw', seat: 2 }] });
  ok('lawan menarik: tanpa tawaran', g3.rec.prompts.length, 0); }

// ---------- 5. identitas kartu & seleksi bertahan antar pembaruan ----------
{ const st = mkGame(), g = make(); g.onlineStart({ code: 'A' }, fakeApi({}));
  g.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const card = g.P[0].hand[2]; g.setSel([card]);
  g.onlineApply({ view: viewFor(st, 0, 2), events: [] });
  ok('objek kartu sama (hover/seleksi tetap valid)', [g.P[0].hand[2] === card, g.st().selectedHandCards[0] === card], [true, true]);
  st.seats[0].hand = st.seats[0].hand.filter(c => c.id !== card.id); g.onlineApply({ view: viewFor(st, 0, 3), events: [] });
  ok('kartu terpilih yang hilang dari tangan dibuang dari seleksi', g.st().selectedHandCards.length, 0); }

// ---------- 5b. sync delta: seq sama -> tidak render ulang ----------
{ const st = mkGame(), g = make(); g.onlineStart({ code: 'A' }, fakeApi({}));
  const v = viewFor(st, 0, 1);
  g.onlineApply({ seq: 3, serverNow: 1, view: v, events: [] });
  const renders = g.rec.anims.length;
  g.onlineApply({ seq: 3, serverNow: 2, view: v, events: [] });
  ok('sync delta: seq sama -> tidak render ulang', g.rec.anims.length, renders);
  g.onlineApply({ seq: 4, serverNow: 3, view: v, events: [] });
  ok('seq baru -> render lagi', g.rec.anims.length > renders, true); }

// ---------- 5c. pacing gerakan bot: antrean, gabung sync baru, tanpa putar ulang ----------
{ const st = mkGame(), g = make(); g.onlineStart({ code: 'A' }, fakeApi({}));
  g.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const v = viewFor(st, 0, 2), c1 = C(0, 7);
  g.cache[c1.id] = { position: { set(x, y, z) { g.rec.flight.push([x, y, z]); } } };
  g.onlineApply({ view: v, events: [{ seq: 1, type: 'draw', seat: 2 }, { seq: 2, type: 'discard', seat: 2, card: c1 }] });
  ok('gerakan bot pertama langsung main, sisanya antre', [g.rec.snd.filter(x => x !== 'turn'), g.st().ONLINE.botFxQ.length], [['draw'], 1]);
  ok('pesan status: menunggu bot yang sedang main', g.rec.msgs.at(-1), 'online.waiting{"name":"P2"}');
  g.onlineApply({ view: v, events: [{ seq: 3, type: 'meld', seat: 3, cards: [C(0, 3), C(0, 4), C(0, 5)], value: 15 }] });
  ok('sync baru menempel di antrean lama, bukan main dobel', g.st().ONLINE.botFxQ.length, 2);
  ok('selama antrean jalan tidak ada suara dobel', g.rec.snd.filter(x => x !== 'turn'), ['draw']);
  g.drainTimers();
  ok('antrean habis berurutan', g.rec.snd.filter(x => x !== 'turn'), ['draw', 'discard', 'meld']);
  ok('kartu buangan bot diterbangkan dari kursinya', [g.spawnHint[c1.id], g.rec.flight], [{ x: 20, z: 20 }, [[20, 0.1, 20]]]);
  ok('pesan giliran kembali normal setelah antrean habis', g.rec.msgs.at(-1), 'msg.yourTurn');
  const n0 = g.rec.snd.length;
  g.onlineApply({ seq: 9, serverNow: 9, view: v, events: [] });
  g.onlineApply({ seq: 9, serverNow: 10, view: v, events: [] });
  ok('sync delta seq sama: tidak ada efek baru', g.rec.snd.length, n0); }

// ---------- 5d. tampilan bot dilangkahkan (draw/eat tidak langsung lompat ke akhir) ----------
// Skenario nyata dari mesin: pemain tarik lalu buang; satu sync membawa gerakan
// bot (draw/discard/eat/meld). Bot memilih lewat Math.random() di bot.js, jadi
// cari seed yang menghasilkan >=2 draw, >=1 eat, >=1 discard dalam satu sync;
// semua ekspektasi diturunkan dari event seed itu (bukan angka mati).
{ let found = null;
  for (let seed = 1; seed <= 300 && !found; seed++) {
    const seats = [0, 1, 2, 3].map(i => ({ uid: 'u' + i, name: 'P' + i, avatar: i, isBot: i !== 0 }));
    const st = createGame({ seats, seed }); st.starter = 0; begin(st, 1000);
    if (st.cur !== 0 || st.phase !== 'draw') continue;
    const v0 = viewFor(st, 0, 1000);
    const drawCard = st.seats[0].hand[0];
    const r1 = act(st, 0, { type: 'draw' }, 2000);
    if (!r1.ok) continue;
    const v1 = viewFor(st, 0, 2000);
    const disc = st.seats[0].hand.find(c => c.id !== drawCard.id);
    const r2 = act(st, 0, { type: 'discard', id: disc.id }, 3000);
    if (!r2.ok) continue;
    const evs = eventsFor(r2.events, 0);
    const botEvs = evs.filter(e => e.seat != null && e.seat !== 0 && ['draw', 'eat', 'meld', 'discard', 'pluck', 'timeout', 'autopilot', 'takeover'].includes(e.type));
    const n = t => botEvs.filter(e => e.type === t).length;
    if (n('draw') >= 2 && n('eat') >= 1 && n('discard') >= 1 && botEvs.length >= 5) found = { st, r1, r2, evs, botEvs, disc, v0, v1, v2: viewFor(st, 0, 3000) };
  }
  ok('skenario eat ditemukan (seed dicari 1..300)', !!found, true);
  const { st, r1, r2, evs, botEvs, disc, v0, v1, v2 } = found;
  const g = make(); g.onlineStart({ code: 'A' }, fakeApi({}));
  g.onlineApply({ view: v0, events: [] });
  const deck0 = g.st().deck.length;
  g.onlineApply({ view: v1, events: eventsFor(r1.events, 0) });
  ok('tarik sendiri: tumpukan -1, tangan +1', [g.st().deck.length, g.P[0].hand.length], [deck0 - 1, 8]);
  const fin = mapView(v2);
  g.onlineApply({ view: v2, events: evs });
  // Langsung setelah sync: buangan sendiri terlihat, TAPI baru 1 gerakan bot yang
  // dilangkahkan — tumpukan belum di nilai akhir (draw bot masih ada yang antre).
  ok('buangan sendiri langsung terlihat di pool', g.st().pool.map(c => c.id)[0], disc.id);
  ok('tumpukan bergerak satu langkah, belum nilai akhir', g.st().deck.length > fin.deck.length && g.st().deck.length <= deck0 - 1, true);
  { const first = botEvs[0], li = (first.seat + 4) % 4; // indeks lokal = kursi server (you = 0)
    if (first.type === 'draw') ok('langkah pertama draw: tangan bot itu +1', [g.P[li].hand.length, g.P.filter((_, i) => i !== li && i !== 0).every(p => p.hand.length === 7)], [8, true]);
    if (first.type === 'discard') ok('langkah pertama discard: tangan bot itu -1, pool +1', [g.P[li].hand.length, g.st().pool.length], [6, 2]);
    if (first.type === 'meld') ok('langkah pertama meld: seri bot itu tampil', [g.P[li].melds.length, g.P[li].hand.length], [1, 7 - first.cards.length]); }
  ok('sisa antrean = gerakan bot - 1', g.st().ONLINE.botFxQ.length, botEvs.length - 1);
  ok('view akhir disimpan, belum diterapkan', !!g.st().ONLINE.pendingFinal, true);
  // Langkahkan satu per satu; eat harus mengeluarkan kartu yang diambil dari pool
  // tepat pada langkahnya (bukan sebelumnya).
  let eatChecked = false, steps = 0;
  while (g.timersLeft() && steps++ < 20) {
    const next = g.st().ONLINE.botFxQ[0];
    if (next && next.e.type === 'eat') {
      const before = g.st().pool.map(c => c.id);
      ok('sebelum langkah eat: kartu yang diambil masih di pool', next.e.taken.every(t => before.includes(t.id)), true);
      g.stepTimers();
      ok('langkah eat: kartu yang diambil keluar dari pool', next.e.taken.every(t => !g.st().pool.map(c => c.id).includes(t.id)), true);
      eatChecked = true;
    } else g.stepTimers();
  }
  ok('langkah eat teramati', eatChecked, true);
  ok('antrean habis, tidak ada timer tersisa', [g.st().ONLINE.botFxQ.length, g.timersLeft()], [0, 0]);
  // Setelah habis: tampilan sama persis dengan view akhir server (resinkronisasi).
  ok('habis: tumpukan sama dengan view akhir', g.st().deck.length, fin.deck.length);
  ok('habis: pool sama dengan view akhir', g.st().pool.map(c => c.id), fin.pool.map(c => c.id));
  ok('habis: tangan tiap bot sama dengan view akhir', g.P.slice(1).map(p => p.hand.length), fin.players.slice(1).map(p => p.hand.length));
  ok('habis: melds tiap bot sama dengan view akhir', g.P.slice(1).map(p => p.melds.length), fin.players.slice(1).map(p => p.melds.length));
  ok('habis: tangan sendiri tidak berubah oleh langkah bot', g.P[0].hand.map(c => c.id), fin.players[0].hand.map(c => c.id));
  ok('habis: giliran kembali ke pemain', g.rec.msgs.at(-1), 'msg.yourTurn');
  ok('habis: tidak ada kartu ganda di pool/tangan (langkah tidak dobel)', (() => { const ids = [...g.st().pool, ...g.P.flatMap(p => p.hand)].map(c => c.id); return new Set(ids).size === ids.length; })(), true); }

// ---------- 5e. kartu pengganti yang hilang tidak diterbangkan ke tumpukan ----------
// Regresi: tiap discard bot, placeholder tangan terakhir (positional, id >= 100)
// hilang dari layout dan layout() lama menerbangkannya kembali ke deck —
// terlihat seperti kartu kedua yang ikut kembali ke stack saat buang.
// Placeholder yang hilang harus langsung disembunyikan (di posisi deck, supaya
// kalau dipakai lagi terbang dari deck ke tangan); kartu asli tetap diterbangkan
// ke deck (efek reshuffle akhir ronde).
{ const g = make();
  const mesh = (id, zone) => ({ visible: true, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, userData: { zone, wait: 0, t: { x: 1, y: 1, z: 1 } } });
  g.cache[120] = mesh(120, 'h2'); // placeholder tangan bot (PH.hand)
  g.cache[5] = mesh(5, 'h0'); // kartu asli pemain
  g.cache[900] = mesh(900, 'pool'); // kartu tertutup di pool
  g.cache[7] = mesh(7, 'pool'); // kartu asli di pool (tetap terlihat)
  g.retireUnseenMeshes({ 7: 1 });
  ok('placeholder hilang: langsung disembunyikan, tanpa target terbang', [g.cache[120].visible, g.cache[120].userData.t], [false, null]);
  ok('placeholder disembunyikan di posisi tumpukan (DX, pileTop)', [g.cache[120].position.x, g.cache[120].position.y, g.cache[120].position.z], [5, 0.1, 0]);
  ok('kartu asli hilang: diterbangkan ke deck', [g.cache[5].userData.zone, g.cache[5].userData.t.x, g.cache[5].visible], ['deck', 5, true]);
  ok('kartu tertutup (900) tetap diterbangkan ke deck', g.cache[900].userData.zone, 'deck');
  ok('kartu yang masih terlihat tidak disentuh', [g.cache[7].visible, g.cache[7].userData.zone], [true, 'pool']);
  g.retireUnseenMeshes({ 120: 1, 5: 1, 900: 1, 7: 1 });
  ok('semua terlihat: tidak ada yang disembunyikan/diterbangkan', [g.cache[120].visible, g.cache[5].userData.zone], [false, 'deck']); }

// ---------- 5f. banner giliran online seperti mode offline ----------
// Offline: tiap giliran muncul banner besar "Your turn" / "Bot 1's turn".
// Online dulu hanya mengubah baris status kecil; sekarang onlineTurnBanner
// menampilkan banner yang sama, sekali tiap giliran baru (ronde + kursi).
{ const st = mkGame(), g = make(); g.onlineStart({ code: 'A' }, fakeApi({})); g.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const bans0 = g.rec.ban.length;
  ok('sync pertama: banner giliran muncul sekali', bans0, 1);
  g.onlineApply({ seq: 9, view: viewFor(st, 0, 2), events: [] });
  ok('sync ulang giliran sama: banner tidak dobel', g.rec.ban.length, bans0);
  // Pindah giliran ke kursi 1 (bot): banner "Bot 1's turn" — pakai viewFor
  // dengan st.cur diubah, lalu giliran kembali ke pemain (kursi 0).
  st.cur = 1; st.phase = 'draw';
  g.onlineApply({ seq: 10, view: viewFor(st, 0, 3), events: [] });
  ok('giliran pindah ke bot: banner giliran bot', g.rec.ban.at(-1), 'banner.turnOf{"name":"P1"}');
  st.cur = 0;
  g.onlineApply({ seq: 11, view: viewFor(st, 0, 4), events: [] });
  ok('giliran kembali ke pemain: banner Your turn', g.rec.ban.at(-1), 'banner.yourTurn');
  // Jalur tahan (sync bawa gerakan bot): di server asli satu giliran bot
  // jalan utuh dalam satu tick, jadi view yang sampai sudah giliran pemain
  // berikutnya (cur = 0) — banner giliran bot harus datang dari antrean
  // event, bukan dari view; banner "Your turn" baru muncul setelah antrean
  // habis, bukan di awal gerakan bot.
  const g2 = make(); g2.onlineStart({ code: 'A' }, fakeApi({})); g2.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const before = g2.rec.ban.length;
  const newBans = () => g2.rec.ban.slice(before);
  st.cur = 0; st.phase = 'draw';
  g2.onlineApply({ seq: 12, view: viewFor(st, 0, 5), events: [{ seq: 1, type: 'draw', seat: 2 }, { seq: 2, type: 'discard', seat: 2, card: C(0, 7) }] });
  ok('jalur tahan: banner giliran bot dari antrean, bukan banner pemain berikutnya', [newBans().length, newBans().at(-1), g2.st().ONLINE.botFxQ.length], [1, 'banner.turnOf{"name":"P2"}', 1]);
  ok('jalur tahan: banner Your turn belum muncul sebelum antrean habis', newBans().includes('banner.yourTurn'), false);
  g2.drainTimers();
  ok('antrean habis: banner Your turn muncul di giliran pemain', g2.rec.ban.at(-1), 'banner.yourTurn');
  // Dua bot berurutan dalam satu sync: banner tiap bot muncul di awal
  // gerakan bot itu, lalu banner pemain.
  const g5 = make(); g5.onlineStart({ code: 'A' }, fakeApi({})); g5.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const b5 = g5.rec.ban.length;
  st.cur = 0; st.phase = 'draw';
  g5.onlineApply({ seq: 15, view: viewFor(st, 0, 8), events: [{ seq: 1, type: 'draw', seat: 2 }, { seq: 2, type: 'discard', seat: 2, card: C(0, 7) }, { seq: 3, type: 'draw', seat: 3 }, { seq: 4, type: 'discard', seat: 3, card: C(1, 9) }] });
  g5.drainTimers();
  ok('dua bot berurutan: banner Bot 2 lalu Bot 3 lalu Your turn', g5.rec.ban.slice(b5), ['banner.turnOf{"name":"P2"}', 'banner.turnOf{"name":"P3"}', 'banner.yourTurn']);
  // Fase antar ronde: tidak ada banner giliran.
  const g3 = make(); g3.onlineStart({ code: 'A' }, fakeApi({})); g3.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  const b3 = g3.rec.ban.length; st.phase = 'between';
  g3.onlineApply({ seq: 13, view: viewFor(st, 0, 6), events: [] });
  ok('fase between: tidak ada banner giliran baru', g3.rec.ban.length, b3);
  // Pemain sendiri sudah remi (done) tapi giliran terus jalan di antara
  // pemain lain: banner giliran mereka tetap muncul.
  const g4 = make(); g4.onlineStart({ code: 'A' }, fakeApi({})); g4.onlineApply({ view: viewFor(st, 0, 1), events: [] });
  st.seats[0].done = true; st.cur = 3; st.phase = 'draw';
  g4.onlineApply({ seq: 14, view: viewFor(st, 0, 7), events: [] });
  ok('pemain done: banner giliran pemain lain tetap muncul', g4.rec.ban.at(-1), 'banner.turnOf{"name":"P3"}'); }

// ---------- 6. mengirim aksi ----------
{ const g = make(), api = fakeApi({ ok: true }); g.onlineStart({ code: 'A' }, api);
  const a = g.onlineSend({ type: 'draw' }), b = g.onlineSend({ type: 'draw' }); await Promise.all([a, b]);
  ok('klik ganda: hanya satu aksi dikirim', api.calls.length, 1);
  // Perilaku lama (input dibekukan via anim selama menunggu server) sengaja diubah:
  // sekarang hanya 'pending' yang mencegah klik ganda, anim lokal tidak disentuh.
  ok('selama menunggu server input tidak dibekukan (anim tetap false), sesudahnya pending bersih', [g.st().anim, g.st().pending], [false, false]);
  const g2 = make(); g2.onlineStart({ code: 'A' }, fakeApi({ ok: false, error: 'invalid_eat' })); await g2.onlineSend({ type: 'eat' });
  ok('galat aturan ditampilkan dengan teksnya', g2.rec.msgs.at(-1), '«online.err.invalid_eat»');
  const g3 = make(); g3.onlineStart({ code: 'A' }, fakeApi({ ok: false, error: 'aneh' })); await g3.onlineSend({ type: 'x' });
  ok('galat tak dikenal -> pesan umum', g3.rec.msgs.at(-1), '«online.err.generic»');
  const g4 = make(); g4.onlineStart({ code: 'A' }, { send: async () => { throw new Error('putus'); } }); await g4.onlineSend({ type: 'draw' });
  ok('jaringan putus -> menghubungkan ulang & input dibuka lagi', [g4.rec.msgs.at(-1), g4.st().anim], ['online.reconnecting', false]);
  const g5 = make(); await g5.onlineSend({ type: 'draw' }); ok('di luar mode online tidak mengirim apa pun', g5.rec.anims.length, 0); }

// ---------- 7. tombol/klik diarahkan ke server pada mode online ----------
const mkAct = () => new Function(`
  let ONLINE={}, selectedHandCards=[], plk=[], phase='draw', P=[{hand:[],melds:[]}], cur=0, meldMode=false; const sent=[];
  function onlineSend(a){sent.push(a)} function resetEatSelection(){selectedHandCards=[]} const canManualMeld=()=>true;
  ${['draw', 'eatManual', 'discard', 'pluck', 'layManual'].map(fnSrc).join('\n')}
  return { sent, draw, eatManual, discard, pluck, layManual, set sel(v){selectedHandCards=v}, set plk(v){plk=v}, P };
`)();
{ const a = mkAct(), c1 = { id: 7 }, c2 = { id: 9 }, c3 = { id: 11 };
  a.draw(a.P[0]); a.sel = [c1, c2]; a.eatManual(a.P[0], 3); a.discard(a.P[0], c3, false); a.discard(a.P[0], c3, true); a.plk = [{ id: 400 }, { id: 401 }, c1]; a.pluck(a.P[0], c1); a.sel = [c1, c2, c3]; a.layManual(a.P[0]);
  ok('draw/eat/discard/close/pluck/meld -> aksi server yang benar', a.sent, [{ type: 'draw' }, { type: 'eat', k: 3, sel: [7, 9] }, { type: 'discard', id: 11 }, { type: 'close' }, { type: 'pluck', index: 2 }, { type: 'meld', cards: [7, 9, 11] }]); }
ok('semua titik masuk aksi memeriksa ONLINE paling awal', ['function draw(p) {\n  if (ONLINE)', 'function eatManual(p, k) {\n  if (ONLINE)', 'function discard(p, c, closed) {\n  if (ONLINE)', 'function pluck(p, c) {\n  if (ONLINE)', 'function layManual(p) {\n  if (ONLINE)'].every(s => src.includes(s)));

console.log(`${n - bad}/${n} tes sambungan online lulus`);
process.exit(bad ? 1 : 0);
