import CountUp from '../reactbits/CountUp.jsx';

// Votes per player as bars, most votes first. `hit` is the player the bars are about.
export default function Bars({ players, tally, hit, only }) {
  const rows = players.filter((p) => !only || only.includes(p.id))
    .map((p) => ({ ...p, n: tally[p.id] || 0 }))
    .sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.id} className={`bars__row${r.id === hit ? ' is-hit' : ''}`}>
          <span className="bars__name">{r.name}</span>
          <span className="bars__track"><i style={{ width: `${(100 * r.n) / max}%` }} /></span>
          <span className="bars__n" aria-label={`${r.n} votes`}>
            {r.n ? <CountUp to={r.n} duration={0.6} trigger="load" /> : 0}
          </span>
        </li>
      ))}
    </ul>
  );
}
