import { STEPS, stepOf } from '../lib.js';

export default function PhaseBar({ phase }) {
  const at = STEPS.findIndex(([p]) => p === stepOf(phase));
  return (
    <ol className="steps" aria-label="Round progress">
      {STEPS.map(([p, label], i) => (
        <li key={p} className={i === at ? 'on' : i < at ? 'past' : ''} aria-current={i === at ? 'step' : undefined}>
          {p === 'vote' && phase === 'tiebreak' ? 'Tie-break' : label}
        </li>
      ))}
    </ol>
  );
}
