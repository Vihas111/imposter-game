import Card from '../components/Card.jsx';
import VoteGrid from '../components/VoteGrid.jsx';
import { Progress } from './Vote.jsx';
import Reminder from './Reminder.jsx';
import { listNames, plural } from '../lib.js';

// The top vote was tied: everyone votes again, between the tied players only.
export default function Tiebreak({ S, view, pid, send }) {
  const r = S.round;
  const races = [['imposter', r.tally, 'The imposter'], ['third', r.tally3, 'The third imposter']].filter(([k]) => r.runoff[k]);
  const on = view.online;
  const n = on.filter((p) => p.voted).length;
  return (
    <>
      <header className="screen__head">
        <h1 className="h-lg">It’s a tie</h1>
        <p className="mut">Vote again between the tied players. If it ties again, a random draw decides.</p>
        <Reminder round={r} />
      </header>
      {races.map(([kind, tally, title]) => {
        const tied = r.runoff[kind];
        const names = tied.map(view.nameOf);
        const votes = tally[tied[0]] || 0;
        const candidates = S.players.filter((p) => tied.includes(p.id) && p.id !== pid);
        // with both races tied, your two picks should be different people (if the tie allows it)
        const otherKind = kind === 'third' ? 'imposter' : 'third';
        const otherPick = r.runoff[otherKind] ? r.myRunoff[otherKind] : null;
        const blocked = otherPick && candidates.some((p) => p.id !== otherPick) ? otherPick : null;
        return (
          <Card key={kind}>
            <VoteGrid title={races.length > 1 ? title : 'Your vote'}
              hint={`${listNames(names)} tied on ${plural(votes, 'vote')} each.`}
              players={candidates} picked={r.myRunoff[kind]} blocked={blocked} onPick={(id) => send('vote', { target: id, kind })} />
          </Card>
        );
      })}
      <Progress n={n} total={on.length} label="voted again" />
    </>
  );
}
