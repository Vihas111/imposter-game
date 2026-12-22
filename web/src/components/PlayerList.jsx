import StatusMark from '../reactbits/StatusMark.jsx';
import '../reactbits/StatusMark.css';
import Avatar from './Avatar.jsx';

// Everyone in the room. During clues and votes a tick shows who has finished.
export default function PlayerList({ S, pid }) {
  const tickKey = S.phase === 'play' ? 'done' : S.phase === 'vote' || S.phase === 'tiebreak' ? 'voted' : null;
  const on = S.players.filter((p) => p.connected).length;
  return (
    <aside className="card players" aria-label="Players">
      <div className="players__head">
        <h2 className="h-sm">Players</h2>
        <span className="mut small">{on} online</span>
      </div>
      <ul className="players__list">
        {S.players.map((p) => {
          const tags = [p.id === S.host && 'host', p.id === pid && 'you', !p.connected && 'offline'].filter(Boolean).join(' · ');
          return (
            <li key={p.id} className={`player${p.connected ? '' : ' is-off'}${p.id === pid ? ' is-me' : ''}`}>
              <Avatar name={p.name} />
              <span className="player__text">
                <span className="player__name">{p.name}</span>
                {tags && <span className="player__meta">{tags}</span>}
              </span>
              {tickKey && (
                <span className="player__tick" title={p[tickKey] ? 'Finished' : 'Not yet'}>
                  <StatusMark status={p[tickKey] ? 'done' : 'pending'} size={22} color="#6f6a62" doneColor="#49d18a" />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
