const assert = require('assert');
const { youtubeId, cleanItem, pickRoles } = require('./server');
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
console.log('ok');
