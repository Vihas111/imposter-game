// Pure game logic: no sockets, no timers. server.js wires this to Socket.IO,
// and test.js drives it directly.
const crypto = require('crypto');

const TYPES = ['word', 'image', 'youtube'];
const MAX_ITEMS_EACH = 500;

// ---- helpers ----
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

const cleanCode = (c) => String(c || '').trim().toUpperCase();

function newCode(rooms) {
  let c;
  do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(24)]).join('');
  while (rooms[c]);
  return c;
}

function createRoom(code) {
  return { code, players: new Map(), items: [], phase: 'lobby', round: null, hostId: null, settings: { types: ['word'], thirdImposter: false, aware: false } };
}

const voted = (r, id) => r.round.votes.has(id) && (!r.round.accomplice || r.round.votes3.has(id));
const connected = (r) => [...r.players].filter(([, p]) => p.connected).map(([id]) => id);

// Minimum players and items needed before the host can start, given the settings.
const needPlayers = (st) => (st.thirdImposter ? 4 : 3);
const needItems = (st) => (st.aware ? 1 : 2);

// ---- views ----
// Per-player view: never leaks other players' roles or content.
function view(r, pid) {
  const v = {
    code: r.code, you: pid, host: r.hostId, phase: r.phase, settings: r.settings,
    need: { players: needPlayers(r.settings), items: needItems(r.settings) },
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
    v.round = {
      id: rd.id, type: rd.pair.type, content: mine, aware: isImp && rd.pair.b === null,
      myVotes: { imposter: rd.votes.get(pid), third: rd.votes3.get(pid) },
      helps: pid === rd.accomplice ? r.players.get(rd.imposter).name : null,
    };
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

// Move the round on once every connected player has finished the current step.
function advance(r) {
  const rd = r.round;
  const ids = connected(r);
  if (!ids.length || !rd) return;
  if (r.phase === 'play' && ids.every((i) => rd.done.has(i))) r.phase = 'vote';
  else if (r.phase === 'vote' && ids.every((i) => voted(r, i))) r.phase = 'reveal';
}

// Players who left mid-round stay until the round ends so the reveal can name them.
function dropLeavers(r) {
  for (const [id, p] of r.players) {
    if (!p.left) continue;
    r.players.delete(id);
    r.items = r.items.filter((x) => x.owner !== id);
  }
}

// Give the host role to someone online if the current host isn't.
function fixHost(r) {
  if (r.hostId && r.players.get(r.hostId)?.connected) return;
  r.hostId = connected(r)[0] || null;
}

// ---- entering a room ----
// d: {code?, pid, name}; no code = create a room. Returns {room} or {error}.
function enter(rooms, d = {}) {
  const pid = String(d.pid || '').slice(0, 40);
  const name = String(d.name || '').trim().slice(0, 20);
  if (!pid) return { error: 'Missing player id' };
  let code = cleanCode(d.code);
  let r = rooms[code];
  if (!code) {
    if (!name) return { error: 'Enter a name' };
    r = rooms[(code = newCode(rooms))] = createRoom(code);
  }
  if (!r) return { error: 'Room not found', gone: true };
  const p = r.players.get(pid);
  if (!p || p.left) {
    if (!name) return { error: 'Enter a name' };
    if (r.phase !== 'lobby') return { error: 'Game in progress, join between rounds' };
    if ([...r.players].some(([id, q]) => id !== pid && q.name.toLowerCase() === name.toLowerCase())) return { error: 'Name taken' };
    r.players.set(pid, { name, connected: true });
  } else {
    p.connected = true;
  }
  if (!r.hostId || !r.players.get(r.hostId)?.connected) r.hostId = pid;
  return { room: r };
}

// ---- in-room actions ----
// Each returns an error message for the player, or nothing.
function addItem(r, pid, type, raw) {
  const v = cleanItem(type, raw);
  if (!v) return false;
  if (!r.items.some((x) => x.type === type && x.v === v)) r.items.push({ id: crypto.randomBytes(6).toString('hex'), owner: pid, type, v });
  return true;
}
const full = (r, pid) => r.items.filter((x) => x.owner === pid).length >= MAX_ITEMS_EACH;

const actions = {
  settings(r, pid, d) {
    if (pid !== r.hostId || r.phase !== 'lobby') return;
    const st = r.settings;
    if (Array.isArray(d.types)) st.types = TYPES.filter((t) => d.types.includes(t));
    if (typeof d.thirdImposter === 'boolean') st.thirdImposter = d.thirdImposter;
    if (typeof d.aware === 'boolean') st.aware = d.aware;
    // third imposter mode: words/images only
    if (st.thirdImposter) st.types = st.types.filter((t) => t !== 'youtube');
    if (!st.types.length) st.types = ['word'];
  },

  addItem(r, pid, d) {
    if (r.phase !== 'lobby' || !TYPES.includes(d.type)) return;
    if (full(r, pid)) return `Max ${MAX_ITEMS_EACH} items each`;
    if (!addItem(r, pid, d.type, d.v)) return { word: 'Words can be up to 60 characters', image: 'Use an https image link or upload a picture', youtube: 'That doesn’t look like a YouTube link' }[d.type];
  },

  // words from a .txt file: one per line
  addWords(r, pid, d) {
    if (r.phase !== 'lobby' || !Array.isArray(d.words)) return;
    for (const w of d.words.slice(0, 1000)) if (!full(r, pid)) addItem(r, pid, 'word', w);
  },

  removeItem(r, pid, d) {
    r.items = r.items.filter((x) => !(x.id === d.id && x.owner === pid));
  },

  start(r, pid) {
    if (pid !== r.hostId || r.phase !== 'lobby') return;
    const ids = connected(r);
    const st = r.settings;
    if (ids.length < needPlayers(st)) return `Need ${needPlayers(st)}+ players online`;
    // random enabled type with enough items; imposter gets the same type as everyone else
    const need = needItems(st);
    const ok = st.types.filter((t) => r.items.filter((x) => x.type === t).length >= need);
    if (!ok.length) return `Add ${need}+ items of an enabled content type first`;
    const type = ok[crypto.randomInt(ok.length)];
    const [a, b] = shuffle(r.items.filter((x) => x.type === type));
    // aware mode: imposter sees no content, only an "IMPOSTER" label, so only one item is used up
    const used = st.aware ? [a] : [a, b];
    r.items = r.items.filter((x) => !used.includes(x));
    r.round = {
      id: crypto.randomBytes(4).toString('hex'),
      pair: { type, a: a.v, b: st.aware ? null : b.v },
      ...pickRoles(ids, st.thirdImposter),
      done: new Set(), votes: new Map(), votes3: new Map(),
    };
    r.phase = 'play';
  },

  done(r, pid) { if (r.phase === 'play') r.round.done.add(pid); },
  toVote(r, pid) { if (pid === r.hostId && r.phase === 'play') r.phase = 'vote'; },

  // kind: 'imposter' | 'third' (third only in third-imposter mode)
  vote(r, pid, d) {
    const rd = r.round;
    if (r.phase !== 'vote' || d.target === pid || !r.players.has(d.target)) return;
    const third = d.kind === 'third' && rd.accomplice;
    const [mine, other] = third ? [rd.votes3, rd.votes] : [rd.votes, rd.votes3];
    if (other.get(pid) === d.target) return 'Pick two different players';
    mine.set(pid, d.target);
  },

  next(r, pid) {
    if (pid === r.hostId && r.phase === 'reveal') { r.phase = 'lobby'; r.round = null; dropLeavers(r); }
  },

  // leave for good: in the lobby the player and their items go at once
  leave(r, pid) {
    const p = r.players.get(pid);
    p.connected = false;
    if (r.phase === 'lobby') { p.left = true; dropLeavers(r); } else p.left = true;
    fixHost(r);
  },
};

// Run an action for a player already in the room. Returns an error message, if any.
function act(r, pid, ev, d = {}) {
  if (!Object.hasOwn(actions, ev) || !r.players.has(pid)) return;
  const e = actions[ev](r, pid, d || {});
  advance(r);
  return e;
}

// A player's connection dropped (they may come back).
function disconnect(r, pid) {
  const p = r.players.get(pid);
  if (!p) return;
  p.connected = false;
  fixHost(r);
  advance(r);
}

module.exports = { TYPES, youtubeId, cleanItem, shuffle, pickRoles, createRoom, enter, act, disconnect, view, connected };
