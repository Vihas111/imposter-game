import { useState } from 'react';
import SplitFlapText from '../reactbits/SplitFlapText.jsx';
import '../reactbits/SplitFlapText.css';
import ShinyText from '../reactbits/ShinyText.jsx';
import '../reactbits/ShinyText.css';
import Card from '../components/Card.jsx';
import ActionBar, { Primary } from '../components/ActionBar.jsx';
import { TYPE, fileToData, itemLabel, plural } from '../lib.js';

const SHOW = 12; // items shown before "Show all"

// Why the host can't start yet (mirrors the server's checks), or null.
function notReady(S, online) {
  const n = online.length, need = S.need;
  if (n < need.players) return `You need ${need.players} or more players online. There ${n === 1 ? 'is' : 'are'} ${n} now.`;
  if (!S.settings.types.some((t) => S.pool[t] >= need.items)) return `Add at least ${need.items} ${need.items === 1 ? 'item' : 'items'} of one content type to the pool.`;
  return null;
}

function RoomCode({ S, copyInvite, online }) {
  return (
    <Card className="roomcode">
      <h2 className="sr-only">Room code</h2>
      <button type="button" className="flapcode" onClick={copyInvite} aria-label={`Room code ${S.code}. Copy invite link`}>
        <SplitFlapText text={S.code} padTo={4} loop={false} fontSize={54} tileColor="#191817" textColor="#f2ede4"
          tileRadius={10} gap={8} charset="ABCDEFGHJKLMNPQRSTUVWXYZ" align="center" />
      </button>
      <p className="mut small">Tap the code to copy an invite link. {plural(online.length, 'player')} online.</p>
    </Card>
  );
}

function AddPanel({ S, send, toast }) {
  const types = S.settings.types;
  const [type, setType] = useState(types[0]);
  const [v, setV] = useState('');
  const [preview, setPreview] = useState('');
  const t = types.includes(type) ? type : types[0];
  const pick = (next) => { setType(next); setV(''); setPreview(''); };

  const submit = (e) => {
    e.preventDefault();
    const value = preview || v.trim();
    if (!value) return toast(t === 'image' ? 'Add a link or choose a picture' : 'Type something first');
    if (send('addItem', { type: t, v: value })) { setV(''); setPreview(''); }
  };
  const upload = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try { setPreview(await fileToData(f)); setV(''); } catch { toast('That picture couldn’t be read'); }
  };
  const uploadWords = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const words = (await f.text()).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (send('addWords', { words })) toast(`Adding ${Math.min(words.length, 1000)} words`, 'info');
  };

  return (
    <Card className="add">
      <div className="card__head">
        <h2 className="h-sm">Add to the pool</h2>
        <span className="mut small">Only you see what you add</span>
      </div>
      {types.length > 1 && (
        <div className="seg" role="group" aria-label="Content type">
          {types.map((x) => (
            <button key={x} type="button" aria-pressed={x === t} onClick={() => pick(x)}>{TYPE[x].label}</button>
          ))}
        </div>
      )}
      <form className="row" onSubmit={submit}>
        <input value={v} maxLength={TYPE[t].max} placeholder={TYPE[t].placeholder} aria-label={TYPE[t].placeholder}
          onChange={(e) => { setV(e.target.value); if (preview) setPreview(''); }} />
        <button type="submit" className="btn">Add</button>
      </form>
      {t === 'image' && preview && (
        <div className="preview">
          <img src={preview} alt="" />
          <span className="small grow">Picture ready. Press Add.</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPreview('')}>Remove</button>
        </div>
      )}
      {t === 'image' && (
        <label className="btn btn--ghost btn--sm file-btn">
          Upload a picture
          <input type="file" accept="image/*" onChange={upload} />
        </label>
      )}
      {t === 'word' && (
        <div className="row row--center">
          <label className="btn btn--ghost btn--sm file-btn">
            Upload a .txt list
            <input type="file" accept=".txt,text/plain" onChange={uploadWords} />
          </label>
          <span className="mut small">One word per line</span>
        </div>
      )}
    </Card>
  );
}

function Pool({ S, send }) {
  const need = S.need.items;
  return (
    <Card className="pool">
      <div className="card__head">
        <h2 className="h-sm">The pool</h2>
        <span className="mut small">Each round uses up what it picks</span>
      </div>
      <div className="stats">
        {S.settings.types.map((t) => (
          <div key={t} className={`stat${S.pool[t] < need ? ' is-low' : ''}`}>
            <b>{S.pool[t]}</b>
            <span>{TYPE[t].label}</span>
          </div>
        ))}
      </div>
      <Mine S={S} send={send} />
    </Card>
  );
}

// Your own items: a wrapping list, so long words and links are never cut off in a tiny scroll box.
function Mine({ S, send }) {
  const [all, setAll] = useState(false);
  const items = [...S.mine].reverse(); // newest first
  const shown = all ? items : items.slice(0, SHOW);
  return (
    <div className="mine">
      <h3 className="mine__title">Yours <span className="mut">({items.length})</span></h3>
      {items.length === 0 && <p className="mut small">Nothing yet. What you add stays secret.</p>}
      <ul className="mine__list">
        {shown.map((m) => <MineItem key={m.id} m={m} send={send} />)}
      </ul>
      {items.length > SHOW && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAll((x) => !x)}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

function MineItem({ m, send }) {
  const label = itemLabel(m.type, m.v);
  return (
    <li className={`chip chip--${m.type}`}>
      {m.type === 'image' && <img src={m.v} alt="" loading="lazy" />}
      {m.type === 'youtube' && <img src={`https://i.ytimg.com/vi/${m.v}/default.jpg`} alt="" loading="lazy" />}
      <span className="chip__text" title={label}>{label}</span>
      <button type="button" className="chip__x" aria-label={`Remove ${label}`} onClick={() => send('removeItem', { id: m.id })}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
      </button>
    </li>
  );
}

function Settings({ S, isHost, send }) {
  const st = S.settings;
  return (
    <Card className="settings">
      <div className="card__head">
        <h2 className="h-sm">Round settings</h2>
        {!isHost && <span className="mut small">Set by the host</span>}
      </div>
      <div className="setting">
        <p className="setting__label" id="set-content">Content</p>
        <div className="chips" role="group" aria-labelledby="set-content">
          {Object.keys(TYPE).map((t) => {
            const on = st.types.includes(t);
            const blocked = t === 'youtube' && st.thirdImposter;
            return (
              <button key={t} type="button" className="toggle" aria-pressed={on} disabled={!isHost || blocked}
                title={blocked ? 'Not available with a third imposter' : undefined}
                onClick={() => send('settings', { types: on ? st.types.filter((x) => x !== t) : [...st.types, t] })}>
                {TYPE[t].label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="setting">
        <p className="setting__label" id="set-mode">Imposter mode</p>
        <div className="seg" role="group" aria-labelledby="set-mode">
          {[[false, 'Unaware'], [true, 'Aware']].map(([aware, text]) => (
            <button key={text} type="button" aria-pressed={st.aware === aware} disabled={!isHost} onClick={() => send('settings', { aware })}>{text}</button>
          ))}
        </div>
        <p className="mut small">{st.aware ? 'The imposter sees only “Imposter” and has to bluff.' : 'The imposter gets different content and may not know they’re the imposter.'}</p>
      </div>
      <label className="setting switch">
        <input type="checkbox" checked={st.thirdImposter} disabled={!isHost} onChange={(e) => send('settings', { thirdImposter: e.target.checked })} />
        <span className="switch__track" aria-hidden="true" />
        <span>
          <span className="setting__label">Third imposter</span>
          <span className="mut small block">A secret helper who knows who the imposter is. Words and pictures only, 4 or more players.</span>
        </span>
      </label>
    </Card>
  );
}

export default function Lobby({ S, view, send, toast, copyInvite }) {
  const why = view.isHost && notReady(S, view.online);
  return (
    <>
      <RoomCode S={S} copyInvite={copyInvite} online={view.online} />
      <AddPanel key={S.settings.types.join()} S={S} send={send} toast={toast} />
      <Pool S={S} send={send} />
      <Settings S={S} isHost={view.isHost} send={send} />
      <ActionBar why={why}>
        {view.isHost
          ? <Primary className="btn--block" disabled={!!why} onClick={() => send('start')}>Start the round</Primary>
          : <ShinyText text={`Waiting for ${view.nameOf(S.host)} to start the round`} color="#a9a297" shineColor="#f2ede4" speed={3} className="wait" />}
      </ActionBar>
    </>
  );
}
