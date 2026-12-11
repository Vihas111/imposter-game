const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const TYPES = ['word', 'image', 'youtube'];

// ---- pure helpers (tested in test.js) ----
function youtubeId(s) {
  const m = String(s || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/);
  return m ? m[1] : null;
}

function cleanItem(type, v) {
  v = String(v || '').trim();
  if (type === 'word') return v && v.length <= 60 ? v : null;
  if (type === 'image') {
    if (/^https:\/\/\S{1,500}$/.test(v)) return v;
    if (v.length < 2.5e6 && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) return v;
    return null;
  }
  if (type === 'youtube') return youtubeId(v);
  return null;
}

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickRoles(ids, third) {
  const s = shuffle(ids);
  return { imposter: s[0], accomplice: third ? s[1] : null };
}

module.exports = { youtubeId, cleanItem, pickRoles };
if (require.main !== module) return;

// ---- server ----
const app = express();
app.use(express.static('public'));
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 3e6 });

const rooms = {};
const newCode = () => {
  let c;
  do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(24)]).join('');
  while (rooms[c]);
  return c;
};

const voted = (r, id) => r.round.votes.has(id) && (!r.round.accomplice || r.round.votes3.has(id));
const connected = (r) => [...r.players].filter(([, p]) => p.connected).map(([id]) => id);

// Per-player view: never leaks other players' roles/content.
function view(r, pid) {
  const v = {
    code: r.code, you: pid, host: r.hostId, phase: r.phase, settings: r.settings,
    players: [...r.players].map(([id, p]) => ({
      id, name: p.name, connected: p.connected,
      done: r.round ? r.round.done.has(id) : false,
      voted: r.round ? voted(r, id) : false,
    })),
    pool: Object.fromEntries(TYPES.map((t) => [t, r.items.filter((x) => x.type === t).length])),
    mine: r.items.filter((x) => x.owner === pid).map(({ id, type, v }) => ({ id, type, v })),
  };
  const rd = r.round;
  if (rd && r.phase !== 'lobby') {
    const isImp = pid === rd.imposter;
    const mine = isImp ? rd.pair.b : rd.pair.a; // b is null in aware mode
    v.round = { type: rd.pair.type, content: mine, aware: isImp && rd.pair.b === null, myVotes: { imposter: rd.votes.get(pid), third: rd.votes3.get(pid) }, helps: pid === rd.accomplice ? r.players.get(rd.imposter).name : null };
    if (r.phase === 'reveal') {
      const count = (m) => { const t = {}; m.forEach((x) => (t[x] = (t[x] || 0) + 1)); return t; };
      const caught = (t, who) => { const top = Math.max(0, ...Object.values(t)); const w = Object.keys(t).filter((k) => t[k] === top); return w.length === 1 && w[0] === who; };
      const tally = count(rd.votes), tally3 = count(rd.votes3);
      v.round.reveal = {
        a: rd.pair.a, b: rd.pair.b, imposter: rd.imposter, accomplice: rd.accomplice, tally, tally3,
        caught: caught(tally, rd.imposter), caught3: rd.accomplice ? caught(tally3, rd.accomplice) : null,
      };
    }
  }
  return v;
}

function push(r) {
  r.players.forEach((p, id) => p.connected && io.to(p.sid).emit('state', view(r, id)));
}

function check(r) {
  const rd = r.round;
  const ids = connected(r);
  if (!ids.length) return;
  if (r.phase === 'play' && ids.every((i) => rd.done.has(i))) r.phase = 'vote';
  else if (r.phase === 'vote' && ids.every((i) => voted(r, i))) r.phase = 'reveal';
}

io.on('connection', (socket) => {
  const on = (ev, fn) =>
    socket.on(ev, (d = {}) => {
      try {
        const r = rooms[socket.data.code];
        const pid = socket.data.pid;
        if (ev !== 'enter' && !(r && r.players.has(pid))) return;
        fn(d, r, pid);
        if (r) { check(r); push(r); }
      } catch (e) { console.error(e); }
    });

  const err = (m) => socket.emit('err', m);
  const join = (r, pid, name) => {
    let p = r.players.get(pid);
    if (!p) { p = { name }; r.players.set(pid, p); }
    Object.assign(p, { sid: socket.id, connected: true });
    if (!r.hostId || !r.players.get(r.hostId)?.connected) r.hostId = pid;
    socket.data = { code: r.code, pid };
    clearTimeout(r.gc);
    push(r);
  };

  // enter: {code?, pid, name}; no code = create a room
  socket.on('enter', (d = {}) => {
    const pid = String(d.pid || '').slice(0, 40);
    const name = String(d.name || '').trim().slice(0, 20);
    if (!pid) return;
    let r = rooms[String(d.code || '').toUpperCase()];
    if (!d.code) {
      if (!name) return err('Enter a name');
      r = rooms[(d.code = newCode())] = { code: d.code, players: new Map(), items: [], phase: 'lobby', round: null, settings: { types: ['word'], thirdImposter: false, aware: false } };
    }
    if (!r) return err('Room not found');
    const known = r.players.has(pid);
    if (!known && !name) return err('Enter a name');
    if (!known && r.phase !== 'lobby') return err('Game in progress, join between rounds');
    if (!known && [...r.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) return err('Name taken');
    join(r, pid, name);
  });

  on('settings', (d, r, pid) => {
    if (pid !== r.hostId || r.phase !== 'lobby') return;
    const st = r.settings;
    if (Array.isArray(d.types)) st.types = TYPES.filter((t) => d.types.includes(t));
    if (typeof d.thirdImposter === 'boolean') st.thirdImposter = d.thirdImposter;
    if (typeof d.aware === 'boolean') st.aware = d.aware;
    // third imposter mode: words/images only
    if (st.thirdImposter) st.types = st.types.filter((t) => t !== 'youtube');
    if (!st.types.length) st.types = ['word'];
  });

  const add = (r, pid, type, raw) => {
    const v = cleanItem(type, raw);
    if (!v) return false;
    if (!r.items.some((x) => x.type === type && x.v === v)) r.items.push({ id: crypto.randomBytes(6).toString('hex'), owner: pid, type, v });
    return true;
  };
  const full = (r, pid) => r.items.filter((x) => x.owner === pid).length >= 500;

  on('addItem', (d, r, pid) => {
    if (r.phase !== 'lobby' || !TYPES.includes(d.type)) return;
    if (full(r, pid)) return err('Max 500 items each');
    if (!add(r, pid, d.type, d.v)) err('Invalid ' + d.type);
  });

  // words from a .txt file: one per line
  on('addWords', (d, r, pid) => {
    if (r.phase !== 'lobby' || !Array.isArray(d.words)) return;
    for (const w of d.words.slice(0, 1000)) if (!full(r, pid)) add(r, pid, 'word', w);
  });

  on('removeItem', (d, r, pid) => {
    r.items = r.items.filter((x) => !(x.id === d.id && x.owner === pid));
  });

  on('start', (d, r, pid) => {
    if (pid !== r.hostId || r.phase !== 'lobby') return;
    const ids = connected(r);
    const { types, thirdImposter } = r.settings;
    if (ids.length < (thirdImposter ? 4 : 3)) return err(`Need ${thirdImposter ? 4 : 3}+ players`);
    // random enabled type with 2+ items; imposter gets same type as everyone else
    const need = r.settings.aware ? 1 : 2;
    const ok = types.filter((t) => r.items.filter((x) => x.type === t).length >= need);
    if (!ok.length) return err(`Need ${need}+ items of an enabled content type`);
    const type = ok[crypto.randomInt(ok.length)];
    const [a, b] = shuffle(r.items.filter((x) => x.type === type));
    r.items = r.items.filter((x) => x !== a && x !== b);
    // aware mode: imposter sees no content, only an "IMPOSTER" label
    const roles = pickRoles(ids, thirdImposter);
    r.round = { pair: { type, a: a.v, b: r.settings.aware ? null : b.v }, ...roles, done: new Set(), votes: new Map(), votes3: new Map() };
    r.phase = 'play';
  });

  on('done', (d, r, pid) => { if (r.phase === 'play') r.round.done.add(pid); });
  on('toVote', (d, r, pid) => { if (pid === r.hostId && r.phase === 'play') r.phase = 'vote'; });

  // kind: 'imposter' | 'third' (third only in third-imposter mode)
  on('vote', (d, r, pid) => {
    const rd = r.round;
    if (r.phase !== 'vote' || d.target === pid || !r.players.has(d.target)) return;
    const third = d.kind === 'third' && rd.accomplice;
    const [mine, other] = third ? [rd.votes3, rd.votes] : [rd.votes, rd.votes3];
    if (other.get(pid) === d.target) return err('Pick two different players');
    mine.set(pid, d.target);
  });

  on('next', (d, r, pid) => {
    if (pid === r.hostId && r.phase === 'reveal') { r.phase = 'lobby'; r.round = null; }
  });

  socket.on('disconnect', () => {
    const r = rooms[socket.data.code];
    const p = r && r.players.get(socket.data.pid);
    if (!p || p.sid !== socket.id) return;
    p.connected = false;
    const ids = connected(r);
    if (!ids.length) { r.gc = setTimeout(() => delete rooms[r.code], 10 * 60 * 1000); return; }
    if (r.hostId === socket.data.pid) r.hostId = ids[0];
    check(r);
    push(r);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('listening'));
