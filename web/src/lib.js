export const TYPE = {
  word: { label: 'Words', one: 'word', placeholder: 'A word or short phrase', yours: 'Your word', max: 60 },
  image: { label: 'Pictures', one: 'picture', placeholder: 'Paste an https image link', yours: 'Your picture', max: 600 },
  youtube: { label: 'YouTube', one: 'clip', placeholder: 'Paste a YouTube link', yours: 'Your clip', max: 600 },
};

export const STEPS = [['lobby', 'Lobby'], ['play', 'Clues'], ['vote', 'Vote'], ['guess', 'Guess'], ['reveal', 'Reveal']];
// the tie-break is part of the vote step
export const stepOf = (phase) => (phase === 'tiebreak' ? 'vote' : phase);

export const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const initial = (name) => ([...String(name).trim()][0] || '?').toUpperCase();
// a steady colour per name, skipping the purple band
export function hueOf(name) {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) % 360;
  return h > 245 && h < 305 ? (h + 70) % 360 : h;
}
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// "Ana", "Ana and Ben", "Ana, Ben and Cy"
export function listNames(names) {
  if (names.length < 2) return names[0] || '';
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

export const itemLabel = (type, v) => (type === 'word' ? v : type === 'youtube' ? 'youtu.be/' + v : v.startsWith('data:') ? 'Uploaded picture' : v);

// crypto.randomUUID only exists on https and localhost; LAN play over plain http needs a fallback.
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Read a picture and shrink it to a JPEG data URL (the server takes up to about 2.5 MB).
export function fileToData(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}
