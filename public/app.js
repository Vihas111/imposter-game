/* Imposter client: renders the state the server pushes and sends player actions back. */
const socket = io();
const $ = (id) => document.getElementById(id);
const pid = localStorage.pid || (localStorage.pid = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)));
const urlRoom = (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase().slice(0, 4);

let S = null;          // latest server state
let rejoining = false; // waiting to hear whether our saved room still exists
let lastPhase = null;
let leaveArmed = null; // timer for the two-tap Leave button
// form values that survive re-renders
const draft = { name: localStorage.name || '', code: urlRoom, type: 'word', v: '', preview: '' };

const TYPE = {
  word: { label: 'Words', one: 'word', icon: '💬', placeholder: 'A word or short phrase', yours: 'Your word' },
  image: { label: 'Images', one: 'image', icon: '🖼️', placeholder: 'Paste an https image link', yours: 'Your picture' },
  youtube: { label: 'YouTube', one: 'clip', icon: '▶️', placeholder: 'Paste a YouTube link', yours: 'Your clip' },
};

// ---------- tiny DOM helpers ----------
// el('div', {className:'x', onclick:fn, attrs:{'aria-label':'y'}}, child, 'text')
function el(tag, props = {}, ...kids) {
  const { attrs, dataset, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) e.setAttribute(k, v);
  if (dataset) Object.assign(e.dataset, dataset);
  kids.flat(Infinity).forEach((k) => k != null && k !== false && k !== '' && e.append(k));
  return e;
}
const btn = (text, onclick, cls = '', props = {}) => el('button', { type: 'button', textContent: text, onclick, className: 'btn ' + cls, ...props });
const send = (ev, d) => socket.emit(ev, d);
const me = () => S.players.find((p) => p.id === pid);
const nameOf = (id) => (S.players.find((p) => p.id === id) || { name: '?' }).name;
const online = () => S.players.filter((p) => p.connected);

function avatar(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)) % 360;
  return el('span', { className: 'avatar', textContent: [...name][0]?.toUpperCase() || '?', style: `background:hsl(${h} 65% 45%)`, attrs: { 'aria-hidden': 'true' } });
}

function toast(message, kind = '') {
  const t = el('div', { className: 'toast ' + kind, textContent: message });
  $('toasts').append(t);
  setTimeout(() => t.classList.add('out'), 3500);
  setTimeout(() => t.remove(), 3800);
}

function progress(n, total, label) {
  return el('div', { className: 'stack' },
    el('div', { className: 'row small' }, el('span', { className: 'grow', textContent: label }), el('b', { textContent: `${n}/${total}` })),
    el('div', { className: 'progress', attrs: { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': n } },
      el('i', { style: `width:${total ? (100 * n) / total : 0}%` })));
}

function content(type, v) {
  if (type === 'image') return el('img', { src: v, alt: 'Secret picture' });
  if (type === 'youtube') return el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + v, title: 'Secret clip', allow: 'encrypted-media; picture-in-picture', allowFullscreen: true });
  return v;
}
const label = (type, v) => (type === 'word' ? v : type === 'youtube' ? 'youtu.be/' + v : v.startsWith('data:') ? 'Uploaded picture' : v);

function secretCard(type, v, flip) {
  return el('div', { className: 'card' + (type !== 'word' ? ' media' : '') + (flip ? ' flip' : '') }, content(type, v));
}
function imposterCard(flip, sub) {
  return el('div', { className: 'card imposter' + (flip ? ' flip' : '') },
    el('div', {}, el('span', { className: 'imposter-word', textContent: 'IMPOSTER' }), sub && el('span', { className: 'sub', textContent: sub })));
}

// read + downscale an image file to a jpeg data URL
function fileToData(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}

async function copyInvite() {
  const link = `${location.origin}${location.pathname}?room=${S.code}`;
  try {
    await navigator.clipboard.writeText(link);
    toast('Invite link copied', 'info');
  } catch {
    // clipboard API needs https; fall back to the old way on plain http (e.g. LAN play)
    const ta = el('textarea', { value: link, style: 'position:fixed;opacity:0' });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    toast(ok ? 'Invite link copied' : link, 'info');
  }
}

function leave() {
  if (!leaveArmed) {
    leaveArmed = setTimeout(() => { leaveArmed = null; renderBar(); }, 3000);
    return renderBar();
  }
  clearTimeout(leaveArmed);
  leaveArmed = null;
  send('leave');
  delete localStorage.code;
  S = null;
  render();
}

// ---------- socket ----------
socket.on('connect', () => {
  $('offline').hidden = true;
  renderBar();
  const code = localStorage.code;
  if (code) { rejoining = true; send('enter', { pid, code }); }
});
socket.on('disconnect', () => { $('offline').hidden = false; renderBar(); });
socket.on('state', (s) => {
  rejoining = false;
  S = s;
  localStorage.code = s.code;
  if (location.search) history.replaceState(null, '', location.pathname);
  render();
});
socket.on('err', (e) => {
  const message = typeof e === 'string' ? e : e.message;
  if (rejoining) {
    // our saved room is gone (server restarted, or it closed): back to the start screen
    rejoining = false;
    delete localStorage.code;
    if (S) toast(e.gone ? 'That room has closed' : message);
    S = null;
    return render();
  }
  toast(message);
});

// ---------- screens ----------
// Each returns { top, stage, main }. stage = { key, build } is only rebuilt when its
// key changes, so a playing YouTube clip isn't restarted by every state update.

function joinScreen() {
  const go = (code) => {
    if (!draft.name.trim()) return toast('Enter your name first');
    localStorage.name = draft.name.trim();
    send('enter', { pid, name: draft.name, code });
  };
  const name = el('input', { type: 'text', placeholder: 'Your name', maxLength: 20, value: draft.name, autocomplete: 'nickname', dataset: { key: 'name' }, attrs: { 'aria-label': 'Your name' }, oninput: (e) => (draft.name = e.target.value),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); go(draft.code.length === 4 ? draft.code : ''); } } });
  const code = el('input', { type: 'text', className: 'code', placeholder: 'Room code', maxLength: 4, value: draft.code, autocomplete: 'off', dataset: { key: 'code' }, attrs: { 'aria-label': 'Room code', autocapitalize: 'characters', spellcheck: 'false' }, oninput: (e) => (draft.code = e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '')) });
  const joinForm = el('form', { className: 'row', onsubmit: (e) => { e.preventDefault(); if (draft.code.length < 4) return toast('Room codes are 4 letters'); go(draft.code); } },
    el('div', { className: 'grow' }, code), el('button', { type: 'submit', className: 'btn' + (urlRoom ? ' primary' : ''), textContent: 'Join' }));
  const create = btn('Create a new room', () => go(''), urlRoom ? 'block' : 'primary block big');
  return {
    top: el('div', { className: 'hero' },
      el('h1', {}, 'Find the ', el('em', { textContent: 'imposter' })),
      el('p', { textContent: 'Everyone gets the same word, picture or clip, except one player. Talk it over on your call, then vote for who’s faking it.' })),
    main: el('div', { className: 'panel stack' },
      el('label', { className: 'small', textContent: 'What should we call you?' }), name,
      ...(urlRoom ? [joinForm, el('div', { className: 'divider', textContent: 'or' }), create] : [create, el('div', { className: 'divider', textContent: 'or join a friend' }), joinForm])),
  };
}

function playerList(showTicks) {
  return el('div', { className: 'players' }, S.players.map((p) => {
    const tags = [p.id === S.host && '👑 host', p.id === pid && 'you', !p.connected && 'offline'].filter(Boolean).join(' · ');
    const tick = showTicks === 'done' ? p.done : showTicks === 'voted' ? p.voted : false;
    return el('div', { className: 'player' + (p.connected ? '' : ' off') + (p.id === pid ? ' me' : '') },
      avatar(p.name),
      el('div', { style: 'min-width:0' }, el('div', { className: 'name', textContent: p.name }), tags && el('div', { className: 'meta', textContent: tags })),
      tick && el('span', { className: 'tick', textContent: '✓', attrs: { 'aria-label': 'ready' } }));
  }));
}

function settingsPanel() {
  const host = S.host === pid, st = S.settings;
  const panel = el('section', { className: 'panel' }, el('h3', {}, 'Round settings', !host && el('span', { className: 'count', textContent: 'set by the host' })));
  const typeChips = el('div', { className: 'chips' }, Object.keys(TYPE).map((t) => {
    const on = st.types.includes(t);
    const blocked = t === 'youtube' && st.thirdImposter;
    return el('button', {
      type: 'button', className: 'chip', disabled: !host || blocked, title: blocked ? 'Not available with a third imposter' : '',
      attrs: { 'aria-pressed': String(on) },
      onclick: () => send('settings', { types: on ? st.types.filter((x) => x !== t) : [...st.types, t] }),
    }, TYPE[t].icon + ' ' + TYPE[t].label);
  }));
  const mode = el('div', { className: 'seg', attrs: { role: 'group', 'aria-label': 'Imposter mode' } },
    [['unaware', 'Unaware'], ['aware', 'Aware']].map(([m, text]) => el('button', {
      type: 'button', textContent: text, disabled: !host, attrs: { 'aria-pressed': String((m === 'aware') === st.aware) },
      onclick: () => send('settings', { aware: m === 'aware' }),
    })));
  const third = el('label', { className: 'switch' },
    el('input', { type: 'checkbox', checked: st.thirdImposter, disabled: !host, onchange: (e) => send('settings', { thirdImposter: e.target.checked }) }),
    el('span', { className: 'track', attrs: { 'aria-hidden': 'true' } }),
    el('span', {}, el('div', { className: 'label', style: 'margin:0', textContent: 'Third imposter' }),
      el('div', { className: 'small', textContent: 'A secret helper who knows who the imposter is. Words and images only, 4+ players.' })));
  panel.append(
    el('div', { className: 'setting' }, el('div', { className: 'label', textContent: 'Content' }), typeChips),
    el('div', { className: 'setting' }, el('div', { className: 'label', textContent: 'Imposter mode' }), mode,
      el('div', { className: 'small hint', textContent: st.aware ? 'The imposter sees only “IMPOSTER” and has to bluff.' : 'The imposter sees different content and may not know they’re the imposter.' })),
    el('div', { className: 'setting' }, third));
  return panel;
}

function poolPanel() {
  const st = S.settings, need = S.need.items;
  return el('section', { className: 'panel' },
    el('h3', {}, 'Content pool', el('span', { className: 'count', textContent: `${need}+ of a type to start` })),
    el('div', { className: 'stats' }, st.types.map((t) => el('div', { className: 'stat' + (S.pool[t] < need ? ' low' : '') },
      el('b', { textContent: S.pool[t] }), el('span', { className: 'small', textContent: TYPE[t].label })))),
    el('p', { className: 'small', style: 'margin-top:10px', textContent: 'Everyone adds to the pool in secret. Each round uses up what it picks.' }));
}

function addPanel() {
  const st = S.settings;
  if (!st.types.includes(draft.type)) { draft.type = st.types[0]; draft.v = ''; draft.preview = ''; }
  const type = draft.type;
  const submit = (e) => {
    e.preventDefault();
    const v = draft.preview || draft.v.trim();
    if (!v) return toast(type === 'image' ? 'Add a link or choose a picture' : 'Type something first');
    send('addItem', { type, v });
    draft.v = ''; draft.preview = '';
    render();
  };
  const input = el('input', {
    type: 'text', placeholder: TYPE[type].placeholder, value: draft.v, maxLength: type === 'word' ? 60 : 600,
    dataset: { key: 'item-' + type }, attrs: { 'aria-label': TYPE[type].placeholder },
    oninput: (e) => { draft.v = e.target.value; if (draft.preview) { draft.preview = ''; render(); } },
  });
  const panel = el('section', { className: 'panel stack' }, el('h3', { textContent: 'Add to the pool' }));
  if (st.types.length > 1) panel.append(el('div', { className: 'seg', attrs: { role: 'tablist', 'aria-label': 'Content type' } },
    st.types.map((t) => el('button', { type: 'button', textContent: TYPE[t].icon + ' ' + TYPE[t].label, attrs: { 'aria-pressed': String(t === type) }, onclick: () => { draft.type = t; draft.v = ''; draft.preview = ''; render(); } }))));
  panel.append(el('form', { className: 'row', onsubmit: submit }, el('div', { className: 'grow' }, input), el('button', { type: 'submit', className: 'btn primary', textContent: 'Add' })));
  if (type === 'image') {
    if (draft.preview) panel.append(el('div', { className: 'preview' }, el('img', { src: draft.preview, alt: '' }), el('span', { className: 'small grow', textContent: 'Picture ready. Press Add.' }),
      btn('Remove', () => { draft.preview = ''; render(); }, 'small ghost')));
    panel.append(el('label', { className: 'btn small file-btn' }, '📷 Upload a picture', el('input', {
      type: 'file', accept: 'image/*', attrs: { 'aria-label': 'Upload a picture' },
      onchange: async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { draft.preview = await fileToData(f); draft.v = ''; render(); } catch { toast('That picture couldn’t be read'); }
      },
    })));
  }
  if (type === 'word') panel.append(el('div', { className: 'row' },
    el('label', { className: 'btn small file-btn' }, '📄 Upload a .txt list', el('input', {
      type: 'file', accept: '.txt,text/plain', attrs: { 'aria-label': 'Upload a word list' },
      onchange: async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const words = (await f.text()).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        send('addWords', { words });
        toast(`Adding ${Math.min(words.length, 1000)} words`, 'info');
        e.target.value = '';
      },
    })), el('span', { className: 'small', textContent: 'one word per line' })));
  return panel;
}

function itemsPanel() {
  const thumb = (m) => m.type === 'image' ? el('img', { className: 'thumb', src: m.v, alt: '', loading: 'lazy' })
    : m.type === 'youtube' ? el('img', { className: 'thumb', src: `https://i.ytimg.com/vi/${m.v}/default.jpg`, alt: '', loading: 'lazy' })
      : el('span', { className: 'thumb', textContent: TYPE.word.icon });
  return el('section', { className: 'panel' },
    el('h3', {}, 'Your secret items', el('span', { className: 'count', textContent: String(S.mine.length) })),
    S.mine.length
      ? el('div', { className: 'items' }, S.mine.map((m) => el('div', { className: 'item' }, thumb(m),
        el('span', { className: 'text', textContent: label(m.type, m.v), title: label(m.type, m.v) }),
        el('button', { type: 'button', className: 'x', textContent: '✕', attrs: { 'aria-label': 'Remove ' + label(m.type, m.v) }, onclick: () => send('removeItem', { id: m.id }) }))))
      : el('div', { className: 'empty', textContent: 'Nothing yet. Only you can see what you add.' }));
}

// Why the host can't start yet (mirrors the server's checks), or null.
function notReady() {
  const n = online().length, need = S.need;
  if (n < need.players) return `Need ${need.players}+ players online (${n} now)`;
  if (!S.settings.types.some((t) => S.pool[t] >= need.items)) return `Add ${need.items}+ items of an enabled type to the pool`;
  return null;
}

function lobbyScreen() {
  const host = S.host === pid;
  const why = host && notReady();
  return {
    top: el('section', { className: 'panel room-code' },
      el('div', { className: 'label', textContent: 'Room code' }),
      el('div', { className: 'code', textContent: S.code }),
      el('div', { className: 'row', style: 'justify-content:center' }, btn('🔗 Copy invite link', copyInvite, 'small'))),
    main: [
      el('section', { className: 'panel' }, el('h3', {}, 'Players', el('span', { className: 'count', textContent: `${online().length} online` })), playerList()),
      settingsPanel(), poolPanel(), addPanel(), itemsPanel(),
      el('div', { className: 'actionbar' }, el('div', { className: 'inner' },
        host ? btn('Start round', () => send('start'), 'primary block big', { disabled: !!why })
          : btn(`Waiting for ${nameOf(S.host)} to start…`, null, 'block big', { disabled: true }),
        why && el('div', { className: 'why', textContent: why }))),
    ],
  };
}

function playScreen() {
  const r = S.round, mine = me(), on = online();
  const doneN = on.filter((p) => p.done).length;
  return {
    top: [
      r.helps && el('div', { className: 'banner accomplice', textContent: `🤝 You’re the third imposter. The imposter is ${r.helps}. Help them guess the word without being obvious.` }),
    ],
    stage: {
      key: 'play:' + r.id,
      build: (flip) => [
        el('div', { className: 'role', textContent: r.aware ? 'Your role' : TYPE[r.type].yours }),
        r.aware ? imposterCard(flip, 'You don’t get the secret. Blend in.') : secretCard(r.type, r.content, flip),
      ],
    },
    main: [
      el('p', { className: 'small', style: 'text-align:center', textContent: 'Take turns giving a clue on the call. Don’t make it too obvious.' }),
      el('section', { className: 'panel stack' },
        progress(doneN, on.length, 'Players done giving clues'),
        playerList('done')),
      el('div', { className: 'actionbar' }, el('div', { className: 'inner stack' },
        mine.done ? btn('Done ✓ waiting for the others', null, 'block big', { disabled: true }) : btn('I’m done', () => send('done'), 'primary block big'),
        S.host === pid && btn('Skip to voting', () => send('toVote'), 'ghost block small'))),
    ],
  };
}

function voteGroup(kind, title) {
  const mv = S.round.myVotes, other = kind === 'third' ? mv.imposter : mv.third;
  return el('section', { className: 'panel' }, el('h3', { textContent: title }),
    el('div', { className: 'vote-grid' }, S.players.filter((p) => p.id !== pid).map((p) => {
      const picked = mv[kind] === p.id, taken = S.settings.thirdImposter && other === p.id;
      return el('button', {
        type: 'button', className: 'vote', disabled: taken, attrs: { 'aria-pressed': String(picked) },
        onclick: () => send('vote', { target: p.id, kind }),
      }, avatar(p.name), el('span', { textContent: p.name }),
      el('span', { className: 'tag', textContent: picked ? 'your vote' : taken ? 'other vote' : !p.connected ? 'offline' : '' }));
    })));
}

function voteScreen() {
  const on = online(), third = S.settings.thirdImposter;
  return {
    top: el('div', { className: 'hero', style: 'padding-top:8px' },
      el('h1', { style: 'font-size:clamp(1.6rem,6vw,2.1rem)', textContent: 'Who’s the imposter?' }),
      el('p', { textContent: 'You can change your vote until everyone has voted.' })),
    main: [
      voteGroup('imposter', third ? 'The imposter' : 'Your vote'),
      third && voteGroup('third', 'The third imposter'),
      el('section', { className: 'panel' }, progress(on.filter((p) => p.voted).length, on.length, 'Players who have voted')),
    ],
  };
}

function bars(tally, hit) {
  const max = Math.max(1, ...Object.values(tally));
  return el('div', { className: 'bars' }, [...S.players].sort((a, b) => (tally[b.id] || 0) - (tally[a.id] || 0)).map((p) =>
    el('div', { className: 'bar-row' + (p.id === hit ? ' hit' : '') },
      el('span', { className: 'n', textContent: p.name + (p.id === hit ? ' 🕵️' : '') }),
      el('span', { className: 'b' }, el('i', { style: `width:${(100 * (tally[p.id] || 0)) / max}%` })),
      el('span', { className: 'v', textContent: tally[p.id] || 0 }))));
}

function revealScreen() {
  const r = S.round, v = r.reveal;
  const win = v.caught || (v.accomplice && v.caught3);
  const headline = v.accomplice && v.caught3 ? 'Third imposter caught! Both imposters lose.' : v.caught ? 'Imposter caught!' : 'Imposter escaped!';
  return {
    top: el('section', { className: 'result ' + (win ? 'win' : 'lose') },
      el('div', { className: 'emoji', textContent: win ? '🎉' : '😈', attrs: { 'aria-hidden': 'true' } }),
      el('h2', { textContent: headline }),
      el('div', { className: 'who' }, 'The imposter was ', el('b', { textContent: nameOf(v.imposter) }),
        v.accomplice && [' and the third imposter was ', el('b', { textContent: nameOf(v.accomplice) })], '.')),
    stage: {
      key: 'reveal:' + r.id,
      build: () => el('div', { className: 'compare' },
        el('div', {}, el('div', { className: 'role', textContent: 'Everyone else' }), secretCard(r.type, v.a)),
        el('div', {}, el('div', { className: 'role', textContent: 'The imposter' }), v.b === null ? imposterCard() : secretCard(r.type, v.b))),
    },
    main: [
      v.caught && v.accomplice && !v.caught3 && el('div', { className: 'banner', textContent: 'Imposter: say your guess for the word out loud!' }),
      el('section', { className: 'panel' }, el('h3', { textContent: 'Votes for the imposter' }), bars(v.tally, v.imposter)),
      v.accomplice && el('section', { className: 'panel' }, el('h3', {}, 'Votes for the third imposter', el('span', { className: 'count', textContent: v.caught3 ? 'caught' : 'escaped' })), bars(v.tally3, v.accomplice)),
      el('div', { className: 'actionbar' }, el('div', { className: 'inner' },
        S.host === pid ? btn('Next round', () => send('next'), 'primary block big') : btn(`Waiting for ${nameOf(S.host)}…`, null, 'block big', { disabled: true }))),
    ],
  };
}

const screens = { lobby: lobbyScreen, play: playScreen, vote: voteScreen, reveal: revealScreen };

// ---------- render ----------
function renderBar() {
  const right = $('bar-right');
  if (!S) return right.replaceChildren(el('span', { className: 'dot' + (socket.connected ? '' : ' off'), title: socket.connected ? 'Connected' : 'Reconnecting' }));
  right.replaceChildren(
    el('span', { className: 'room-pill', textContent: S.code, title: 'Room code' }),
    el('span', { className: 'dot' + (socket.connected ? '' : ' off'), title: socket.connected ? 'Connected' : 'Reconnecting' }),
    btn(leaveArmed ? 'Tap to confirm' : 'Leave', leave, 'small ' + (leaveArmed ? 'danger' : 'ghost')));
}

function renderSteps() {
  const order = ['lobby', 'play', 'vote', 'reveal'], names = ['Lobby', 'Clues', 'Vote', 'Reveal'];
  const at = S ? order.indexOf(S.phase) : -1;
  $('steps').hidden = !S;
  $('steps').replaceChildren(...order.map((p, i) => el('span', { className: i === at ? 'on' : i < at ? 'past' : '', textContent: names[i], attrs: { 'aria-current': i === at ? 'step' : false } })));
}

function render() {
  const phase = S ? S.phase : 'join';
  const view = (S ? screens[S.phase] : joinScreen)();

  // keep focus and caret in the field being typed in across re-renders
  const a = document.activeElement;
  const focus = a && a.dataset && a.dataset.key ? { key: a.dataset.key, s: a.selectionStart, e: a.selectionEnd } : null;

  $('top').replaceChildren(...[view.top].flat(Infinity).filter(Boolean));
  const stage = $('stage'), key = view.stage ? view.stage.key : '';
  if (stage.dataset.key !== key) {
    stage.dataset.key = key;
    stage.replaceChildren(...(view.stage ? [view.stage.build(true)].flat() : []));
  }
  $('app').replaceChildren(...[view.main].flat(Infinity).filter(Boolean));

  if (focus) {
    const f = document.querySelector(`[data-key="${focus.key}"]`);
    if (f) { f.focus(); try { f.setSelectionRange(focus.s, focus.e); } catch { /* not a text field */ } }
  }
  if (phase !== lastPhase) {
    const scr = $('screen');
    scr.classList.remove('enter');
    void scr.offsetWidth; // restart the animation
    scr.classList.add('enter');
    if (lastPhase) window.scrollTo({ top: 0, behavior: 'smooth' });
    lastPhase = phase;
  }
  renderBar();
  renderSteps();
}

render();
