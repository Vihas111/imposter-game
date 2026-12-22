// Run with: npm test (no dependencies needed)
const assert = require('assert');
const game = require('./game');
const { youtubeId, cleanItem, pickRoles, sameWord, tally, leaders, enter, act, disconnect, view } = game;

// ---- helpers ----
assert.strictEqual(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.strictEqual(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=5'), 'dQw4w9WgXcQ');
assert.strictEqual(youtubeId('https://evil.com/?v=dQw4w9WgXcQ'), null);
assert.strictEqual(cleanItem('image', 'http://x.com/a.png'), null);
assert.strictEqual(cleanItem('image', 'javascript:alert(1)'), null);
assert.ok(cleanItem('image', 'https://x.com/a.png'));
assert.strictEqual(cleanItem('word', '  cat '), 'cat');
assert.ok(sameWord('The Apples!', 'apple'), 'guesses ignore case, punctuation, "the" and plurals');
assert.ok(sameWord('café', 'Cafe'));
assert.ok(!sameWord('cat', 'car'));
assert.ok(!sameWord('', ''));
assert.deepStrictEqual(leaders(tally(new Map([['a', 'x'], ['b', 'y'], ['c', 'x']]))), ['x']);
assert.deepStrictEqual(leaders(tally(new Map([['a', 'x'], ['b', 'y']]))).sort(), ['x', 'y']);
assert.deepStrictEqual(leaders({}), []);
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
// the imposter was voted out, so they get one guess at the word before the reveal
assert.strictEqual(room.phase, 'guess');
assert.strictEqual(view(room, civ).round.guessing, imposter);
assert.strictEqual(view(room, civ).round.reveal, undefined, 'nothing is revealed while they guess');
act(room, civ, 'guess', { text: 'anything' });
assert.strictEqual(room.phase, 'guess', 'only the imposter can guess');
assert.ok(act(room, imposter, 'guess', { text: '   ' }), 'an empty guess is refused');
act(room, imposter, 'guess', { text: 'definitely not it' });
assert.strictEqual(room.phase, 'reveal');
let rv = view(room, 'p1').round.reveal;
assert.strictEqual(rv.caught, true);
assert.strictEqual(rv.guess, 'definitely not it');
assert.strictEqual(rv.guessOk, false);
assert.strictEqual(rv.result, 'crew');
act(room, 'p2', 'judge', { ok: true });
assert.strictEqual(view(room, 'p1').round.reveal.result, 'crew', 'only the host can overrule');
act(room, 'p1', 'judge', { ok: true });
rv = view(room, 'p1').round.reveal;
assert.strictEqual(rv.result, 'imposter', 'the host can count a near miss as right');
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
// 1 vote each: a tie-break between the two of them
assert.strictEqual(room.phase, 'tiebreak');
assert.deepStrictEqual([...view(room, 'p1').round.runoff.imposter].sort(), ['p1', 'p2']);
act(room, 'p1', 'vote', { target: 'p1' });
assert.strictEqual(view(room, 'p1').round.myRunoff.imposter, undefined, 'no voting for yourself in a run-off');
act(room, 'p1', 'vote', { target: 'p4' });
assert.strictEqual(view(room, 'p1').round.myRunoff.imposter, undefined, 'only tied players can be picked');
act(room, 'p1', 'vote', { target: 'p2' });
assert.strictEqual(view(room, 'p1').players.find((p) => p.id === 'p1').voted, true);
assert.strictEqual(view(room, 'p1').players.find((p) => p.id === 'p2').voted, false);
act(room, 'p2', 'vote', { target: 'p1' });
// still tied: settled by a draw between them
assert.ok(['guess', 'reveal'].includes(room.phase));
assert.ok(['p1', 'p2'].includes(room.round.out));
assert.strictEqual(room.round.broken.imposter, 'draw');
if (room.phase === 'guess') {
  // aware mode: the caught imposter never saw the word, and guesses it right
  act(room, room.round.imposter, 'guess', { text: room.round.pair.a.toUpperCase() });
  assert.strictEqual(view(room, 'p1').round.reveal.result, 'imposter', 'a right guess wins it for the imposter');
}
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
// everyone votes for the next player along: 1 vote each, so both races tie
const next = (p) => ids[(ids.indexOf(p) + 1) % ids.length];
for (const p of ids) {
  act(room, p, 'vote', { target: next(p), kind: 'imposter' });
  act(room, p, 'vote', { target: next(next(p)), kind: 'third' });
}
assert.strictEqual(room.phase, 'tiebreak');
let tv = view(room, 'p1').round;
assert.strictEqual(tv.runoff.imposter.length, 4);
assert.strictEqual(tv.runoff.third.length, 4);
const v1 = ids.find((p) => p !== rd.imposter);
act(room, v1, 'vote', { target: rd.imposter, kind: 'imposter' });
assert.strictEqual(act(room, v1, 'vote', { target: rd.imposter, kind: 'third' }), 'Pick two different players', 'two different people in a double run-off too');
// run-off: everyone but the imposter backs the imposter, and the same for the third imposter
for (const p of ids) {
  act(room, p, 'vote', { target: p === rd.imposter ? someoneElse(p, rd.accomplice) : rd.imposter, kind: 'imposter' });
  assert.notStrictEqual(room.phase, 'reveal', 'waits for both run-offs');
  act(room, p, 'vote', { target: p === rd.accomplice ? someoneElse(p, rd.imposter) : rd.accomplice, kind: 'third' });
}
// the imposter was caught, so they still guess...
assert.strictEqual(room.phase, 'guess');
act(room, rd.imposter, 'guess', { text: rd.pair.a });
assert.strictEqual(room.phase, 'reveal');
tv = view(room, 'p1').round.reveal;
assert.strictEqual(tv.guessOk, true);
// ...but the third imposter was caught too, so both imposters lose despite the right guess
assert.strictEqual(tv.caught, true);
assert.strictEqual(tv.caught3, true);
assert.strictEqual(tv.broken.imposter, 'runoff');
assert.strictEqual(tv.result, 'crew');
act(room, 'p2', 'next');

// ---- guessing: a picture is judged by the host; the host can skip; leaving skips ----
act(room, 'p2', 'settings', { thirdImposter: false, aware: false, types: ['image'] });
const playToGuess = () => {
  for (const u of ['https://x.com/1.png', 'https://x.com/2.png']) act(room, 'p5', 'addItem', { type: 'image', v: u });
  act(room, 'p2', 'start');
  act(room, 'p2', 'toVote');
  const imp = room.round.imposter;
  for (const p of ids) act(room, p, 'vote', { target: p === imp ? someoneElse(p) : imp, kind: 'imposter' });
  assert.strictEqual(room.phase, 'guess');
  return imp;
};
let imp = playToGuess();
act(room, imp, 'guess', { text: 'a red bicycle' });
rv = view(room, 'p1').round.reveal;
assert.strictEqual(rv.guessOk, null);
assert.strictEqual(rv.result, 'pending', 'the host decides on a picture');
act(room, room.hostId, 'judge', { ok: false });
assert.strictEqual(view(room, 'p1').round.reveal.result, 'crew');
act(room, room.hostId, 'next');

imp = playToGuess();
act(room, imp === room.hostId ? someoneElse(imp) : room.hostId, 'skipGuess');
if (imp !== room.hostId) assert.strictEqual(room.phase, 'reveal', 'the host can skip the guess');
else { act(room, imp, 'guess', { text: 'x' }); }
assert.strictEqual(room.phase, 'reveal');
assert.strictEqual(view(room, 'p1').round.reveal.result, view(room, 'p1').round.reveal.guess ? 'pending' : 'crew');
act(room, room.hostId, 'next');

imp = playToGuess();
disconnect(room, imp);
assert.strictEqual(room.phase, 'reveal', 'an imposter who drops out forfeits the guess');
assert.strictEqual(view(room, room.hostId).round.reveal.result, 'crew');

console.log('ok');
