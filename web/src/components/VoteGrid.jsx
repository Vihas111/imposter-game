import Avatar from './Avatar.jsx';

// A grid of people to vote for. `blocked` are greyed out (say, your other vote).
export default function VoteGrid({ title, hint, players, picked, blocked, onPick, tag }) {
  return (
    <section className="votes" aria-label={title}>
      <div className="votes__head">
        <h2 className="h-sm">{title}</h2>
        {hint && <p className="mut small">{hint}</p>}
      </div>
      <div className="votes__grid">
        {players.map((p) => {
          const on = picked === p.id;
          const off = blocked && blocked === p.id;
          return (
            <button key={p.id} type="button" className={`vote${on ? ' is-on' : ''}`} aria-pressed={on} disabled={off}
              onClick={() => onPick(p.id)}>
              <Avatar name={p.name} size={44} />
              <span className="vote__name">{p.name}</span>
              <span className="vote__tag">{on ? 'Your vote' : off ? 'Your other vote' : tag ? tag(p) : !p.connected ? 'Offline' : ''}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
