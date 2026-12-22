import StatusMark from '../reactbits/StatusMark.jsx';
import '../reactbits/StatusMark.css';
import ShinyText from '../reactbits/ShinyText.jsx';
import '../reactbits/ShinyText.css';
import Card from '../components/Card.jsx';
import SecretCard from '../components/SecretCard.jsx';
import ActionBar, { Primary } from '../components/ActionBar.jsx';

export default function Play({ S, view, send }) {
  const r = S.round;
  const on = view.online;
  const done = on.filter((p) => p.done).length;
  const left = on.length - done;
  return (
    <>
      {r.helps && (
        <div className="banner banner--accomplice">
          You’re the third imposter. The imposter is <b>{r.helps}</b>. Help them blend in without being obvious.
        </div>
      )}
      <Card className="stagecard">
        <SecretCard key={r.id} round={r} />
        <p className="mut center">Take turns giving one clue on the call. Don’t make it too obvious.</p>
      </Card>
      <ActionBar why={view.me.done ? null : `${done} of ${on.length} done giving clues`}>
        {view.me.done
          ? (
            <div className="waitline">
              <StatusMark status="done" size={24} doneColor="#49d18a" />
              <ShinyText text={left ? `You’re done. Waiting for ${left} more` : 'Everyone’s done'} color="#a9a297" shineColor="#f2ede4" speed={3} />
            </div>
          )
          : <Primary className="btn--block" onClick={() => send('done')}>I’m done giving clues</Primary>}
        {view.isHost && <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={() => send('toVote')}>Skip to voting</button>}
      </ActionBar>
    </>
  );
}
