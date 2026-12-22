import Card from '../components/Card.jsx';
import VoteGrid from '../components/VoteGrid.jsx';
import Reminder from './Reminder.jsx';

export default function Vote({ S, view, pid, send }) {
  const r = S.round, mv = r.myVotes, third = S.settings.thirdImposter;
  const others = S.players.filter((p) => p.id !== pid);
  const on = view.online;
  const n = on.filter((p) => p.voted).length;
  return (
    <>
      <header className="screen__head">
        <h1 className="h-lg">Who’s the imposter?</h1>
        <p className="mut">You can change your vote until everyone has voted.</p>
        <Reminder round={r} />
      </header>
      <Card>
        <VoteGrid title={third ? 'The imposter' : 'Your vote'} players={others} picked={mv.imposter}
          blocked={third ? mv.third : null} onPick={(id) => send('vote', { target: id, kind: 'imposter' })} />
      </Card>
      {third && (
        <Card>
          <VoteGrid title="The third imposter" hint="The secret helper. Pick someone else." players={others} picked={mv.third}
            blocked={mv.imposter} onPick={(id) => send('vote', { target: id, kind: 'third' })} />
        </Card>
      )}
      <Progress n={n} total={on.length} label="voted" />
    </>
  );
}

export function Progress({ n, total, label }) {
  return (
    <div className="progress">
      <div className="progress__text"><span>{n} of {total} {label}</span></div>
      <div className="progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n} aria-label={`${n} of ${total} ${label}`}>
        <i style={{ width: `${total ? (100 * n) / total : 0}%` }} />
      </div>
    </div>
  );
}
