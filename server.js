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

const connected = (r) => [...r.players].filter(([, p]) => p.connected).map(([id]) => id);

// Per-player view: never leaks other players' roles/content.
function view(r, pid) {
  const v = {
    code: r.code, you: pid, host: r.hostId, phase: r.phase, settings: r.settings,
    players: [...r.players].map(([id, p]) => ({
      id, name: p.name, connected: p.connected,
      done: r.round ? r.round.done.has(id) : false,
      voted: r.round ? r.round.votes.has(id) : false,
    })),
    pool: Object.fromEntries(TYPES.map((t) => [t, r.pairs.filter((x) => x.type === t).length])),
    mine: r.pairs.filter((x) => x.owner === pid).map(({ id, type, a, b }) => ({ id, type, a, b })),
  };
  const rd = r.round;
  if (rd && r.phase !== 'lobby') {
    const mine = pid === rd.imposter ? rd.pair.b : rd.pair.a;
    v.round = { type: rd.pair.type, content: mine, helps: pid === rd.accomplice ? r.players.get(rd.imposter).name : null };
    if (r.phase === 'reveal') {
      const tally = {};
      rd.votes.forEach((t) => (tally[t] = (tally[t] || 0) + 1));
      const top = Math.max(0, ...Object.values(tally));
      const tops = Object.keys(tally).filter((k) => tally[k] === top);
      v.round.reveal = {
        a: rd.pair.a, b: rd.pair.b, imposter: rd.imposter, accomplice: rd.accomplice, tally,
        caught: tops.length === 1 && tops[0] === rd.imposter,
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
  else if (r.phase === 'vote' && ids.every((i) => rd.votes.has(i))) r.phase = 'reveal';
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
      r = rooms[(d.code = newCode())] = { code: d.code, players: new Map(), pairs: [], phase: 'lobby', round: null, settings: { type: 'word', thirdImposter: false } };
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
    if (TYPES.includes(d.type)) r.settings.type = d.type;
    if (typeof d.thirdImposter === 'boolean') r.settings.thirdImposter = d.thirdImposter;
    // third imposter mode: words/images only
    if (r.settings.thirdImposter && r.settings.type === 'youtube') r.settings.type = 'word';
  });

  on('addPair', (d, r, pid) => {
    if (r.phase !== 'lobby' || !TYPES.includes(d.type)) return;
    const a = cleanItem(d.type, d.a), b = cleanItem(d.type, d.b);
    if (!a || !b) return err('Invalid ' + d.type + ' (both items needed)');
    if (a === b) return err('Items must differ');
    if (r.pairs.filter((x) => x.owner === pid).length >= 20) return err('Max 20 pairs each');
    r.pairs.push({ id: crypto.randomBytes(6).toString('hex'), owner: pid, type: d.type, a, b });
  });

  on('removePair', (d, r, pid) => {
    r.pairs = r.pairs.filter((x) => !(x.id === d.id && x.owner === pid));
  });

  on('start', (d, r, pid) => {
    if (pid !== r.hostId || r.phase !== 'lobby') return;
    const ids = connected(r);
    const { type, thirdImposter } = r.settings;
    if (ids.length < (thirdImposter ? 4 : 3)) return err(`Need ${thirdImposter ? 4 : 3}+ players`);
    const opts = r.pairs.filter((x) => x.type === type);
    if (!opts.length) return err('Add at least one ' + type + ' pair');
    let pair = opts[crypto.randomInt(opts.length)];
    r.pairs = r.pairs.filter((x) => x !== pair);
    if (crypto.randomInt(2)) pair = { ...pair, a: pair.b, b: pair.a };
    const roles = pickRoles(ids, thirdImposter);
    r.round = { pair, ...roles, done: new Set(), votes: new Map() };
    r.phase = 'play';
  });

  on('done', (d, r, pid) => { if (r.phase === 'play') r.round.done.add(pid); });
  on('toVote', (d, r, pid) => { if (pid === r.hostId && r.phase === 'play') r.phase = 'vote'; });

  on('vote', (d, r, pid) => {
    if (r.phase === 'vote' && d.target !== pid && r.players.has(d.target)) r.round.votes.set(pid, d.target);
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
