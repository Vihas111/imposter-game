// Run with: npm test (no dependencies needed)
const assert = require('assert');
const game = require('./game');
const { youtubeId, cleanItem, pickRoles, enter, act, disconnect, view } = game;

// ---- helpers ----
assert.strictEqual(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.strictEqual(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=5'), 'dQw4w9WgXcQ');
assert.strictEqual(youtubeId('https://evil.com/?v=dQw4w9WgXcQ'), null);
assert.strictEqual(cleanItem('image', 'http://x.com/a.png'), null);
assert.strictEqual(cleanItem('image', 'javascript:alert(1)'), null);
assert.ok(cleanItem('image', 'https://x.com/a.png'));
assert.strictEqual(cleanItem('word', '  cat '), 'cat');
for (let i = 0; i < 200; i++) {
  const r = pickRoles(['a', 'b', 'c', 'd'], true);
  assert.notStrictEqual(r.imposter, r.accomplice);
  assert.strictEqual(pickRoles(['a', 'b', 'c'], false).accomplice, null);
}

// ---- a full game ----
const rooms = {};
const room = enter(rooms, { pid: 'p1', name: 'Ana' }).room;
const code = room.code;
assert.match(code, /^[A-Z]{4}$/);
assert.strictEqual(room.hostId, 'p1');
assert.ok(enter(rooms, { pid: 'p2', name: 'Ben', code: ` ${code.toLowerCase()} ` }).room, 'codes are trimmed and case-insensitive');
assert.strictEqual(enter(rooms, { pid: 'p3', name: 'ana', code }).error, 'Name taken');
assert.strictEqual(enter(rooms, { pid: 'p3', name: 'Cy', code: 'ZZZZ' }).gone, true);
enter(rooms, { pid: 'p3', name: 'Cy', code });

assert.match(act(room, 'p1', 'start'), /items/);
act(room, 'p1', 'addItem', { type: 'word', v: 'apple' });
act(room, 'p2', 'addItem', { type: 'word', v: 'pear' });
act(room, 'p2', 'addItem', { type: 'word', v: 'plum' });
assert.ok(act(room, 'p2', 'addItem', { type: 'word', v: 'x'.repeat(61) }), 'too-long word is refused');
assert.strictEqual(act(room, 'p2', 'nope'), undefined, 'unknown events are ignored');
assert.strictEqual(act(room, 'p2', 'constructor'), undefined, 'prototype names are ignored');
assert.deepStrictEqual(view(room, 'p1').mine.map((m) => m.v), ['apple'], 'players only see their own items');

act(room, 'p2', 'start'); // not host: ignored
assert.strictEqual(room.phase, 'lobby');
act(room, 'p1', 'start');
assert.strictEqual(room.phase, 'play');
assert.strictEqual(room.items.length, 1, 'unaware mode uses two items');
const { imposter } = room.round;
const civ = ['p1', 'p2', 'p3'].find((p) => p !== imposter);
assert.notStrictEqual(view(room, imposter).round.content, view(room, civ).round.content);
assert.strictEqual(enter(rooms, { pid: 'p4', name: 'Dee', code }).error, 'Game in progress, join between rounds');

for (const p of ['p1', 'p2', 'p3']) act(room, p, 'done');
assert.strictEqual(room.phase, 'vote');
const others = (p) => ['p1', 'p2', 'p3'].filter((x) => x !== p);
for (const p of ['p1', 'p2', 'p3']) act(room, p, 'vote', { target: p === imposter ? others(p)[0] : imposter, kind: 'imposter' });
assert.strictEqual(room.phase, 'reveal');
const rv = view(room, 'p1').round.reveal;
assert.strictEqual(rv.caught, true);
act(room, 'p1', 'next');
assert.strictEqual(room.phase, 'lobby');

// ---- disconnects, host hand-over, leaving ----
disconnect(room, 'p1');
assert.strictEqual(room.hostId, 'p2', 'host moves to someone online');
enter(rooms, { pid: 'p1', code }); // rejoin without a name
assert.strictEqual(room.players.get('p1').connected, true);
act(room, 'p3', 'addItem', { type: 'word', v: 'kiwi' });
act(room, 'p3', 'leave');
assert.ok(!room.players.has('p3'), 'leaving in the lobby removes the player');
assert.ok(!room.items.some((x) => x.owner === 'p3'), '…and their items');

// ---- aware mode only uses one item; leaving mid-round ----
enter(rooms, { pid: 'p4', name: 'Dee', code });
act(room, 'p2', 'settings', { aware: true });
act(room, 'p4', 'addItem', { type: 'word', v: 'fig' });
const before = room.items.length;
act(room, 'p2', 'start');
assert.strictEqual(room.phase, 'play');
assert.strictEqual(room.items.length, before - 1, 'aware mode uses one item');
assert.strictEqual(view(room, room.round.imposter).round.aware, true);
act(room, 'p4', 'leave');
assert.ok(room.players.has('p4'), 'a player who leaves mid-round stays until the reveal');
for (const p of ['p1', 'p2']) act(room, p, 'done');
assert.strictEqual(room.phase, 'vote', 'the round goes on without them');
act(room, 'p1', 'vote', { target: 'p2' });
act(room, 'p2', 'vote', { target: 'p1' });
assert.strictEqual(room.phase, 'reveal');
act(room, 'p2', 'next');
assert.ok(!room.players.has('p4'), '…and is removed after it');

// ---- third imposter mode ----
for (const [p, n] of [['p5', 'Eve'], ['p6', 'Fin']]) enter(rooms, { pid: p, name: n, code });
act(room, 'p2', 'settings', { thirdImposter: true, aware: false, types: ['word', 'youtube'] });
assert.deepStrictEqual(room.settings.types, ['word'], 'no YouTube with a third imposter');
for (const w of ['a1', 'a2']) act(room, 'p5', 'addItem', { type: 'word', v: w });
act(room, 'p2', 'start');
const rd = room.round;
assert.ok(rd.accomplice && rd.accomplice !== rd.imposter);
assert.strictEqual(view(room, rd.accomplice).round.helps, room.players.get(rd.imposter).name);
act(room, 'p2', 'toVote');
assert.strictEqual(room.phase, 'vote');
const ids = ['p1', 'p2', 'p5', 'p6'];
const someoneElse = (p, not) => ids.find((x) => x !== p && x !== not);
const t = someoneElse('p1');
act(room, 'p1', 'vote', { target: t, kind: 'imposter' });
assert.strictEqual(act(room, 'p1', 'vote', { target: t, kind: 'third' }), 'Pick two different players');
for (const p of ids) {
  const a = someoneElse(p);
  act(room, p, 'vote', { target: a, kind: 'imposter' });
  act(room, p, 'vote', { target: someoneElse(p, a), kind: 'third' });
}
assert.strictEqual(room.phase, 'reveal');

console.log('ok');
