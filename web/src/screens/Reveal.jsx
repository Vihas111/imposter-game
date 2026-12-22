import DecryptedText from '../reactbits/DecryptedText.jsx';
import Card from '../components/Card.jsx';
import Face from '../components/Face.jsx';
import Bars from '../components/Bars.jsx';
import ActionBar, { Primary } from '../components/ActionBar.jsx';
import ShinyText from '../reactbits/ShinyText.jsx';
import '../reactbits/ShinyText.css';
import { listNames } from '../lib.js';

function headline(v) {
  if (v.accomplice && v.caught3) return 'Third imposter caught. Both imposters lose.';
  if (!v.caught) return 'The imposter got away';
  if (v.result === 'pending') return 'Caught. Did they guess it?';
  if (v.result === 'imposter') return 'Caught, but they guessed it';
  return 'Imposter caught';
}

// How a tie was settled, in a sentence (or nothing if there was no tie).
function tieNote(kind, v, nameOf) {
  const how = v.broken[kind];
  if (!how) return null;
  const names = listNames(v.runoff[kind].map(nameOf));
  const out = nameOf(kind === 'third' ? v.out3 : v.out);
  return how === 'draw'
    ? `${names} tied, and tied again in the tie-break, so a random draw picked ${out}.`
    : `${names} tied, so you voted again and picked ${out}.`;
}

export default function Reveal({ S, view, send }) {
  const r = S.round, v = r.reveal;
  const crew = v.result === 'crew';
  const imp = view.nameOf(v.imposter);
  return (
    <>
      <Card className={`result result--${v.result}`}>
        <h1 className="h-lg">{headline(v)}</h1>
        <p className="result__who">
          The imposter was <DecryptedText text={imp} animateOn="view" sequential speed={45} className="red" encryptedClassName="red dim" />
          {v.accomplice && <> and the third imposter was <b>{view.nameOf(v.accomplice)}</b></>}.
        </p>
        <p className="result__win">
          {v.result === 'pending' ? 'The host decides.'
            : v.accomplice && v.caught3 && v.guess && v.guessOk !== false ? 'The guess doesn’t save them: the third imposter was caught, so everyone else wins.'
              : crew ? 'Everyone else wins this round.' : 'The imposter wins this round.'}
        </p>
      </Card>

      {v.guess && (
        <Card className="guessed">
          <div className="card__head">
            <h2 className="h-sm">{imp}’s guess</h2>
            <span className={`verdict verdict--${v.guessOk === true ? 'yes' : v.guessOk === false ? 'no' : 'wait'}`}>
              {v.guessOk === true ? 'Right' : v.guessOk === false ? 'Wrong' : 'Not decided'}
            </span>
          </div>
          <p className="guessed__text">“{v.guess}”</p>
          {r.type === 'word' && <p className="mut small">The word was <b className="fg">{v.a}</b>.</p>}
          {view.isHost && (
            <div className="row">
              <button type="button" className="btn btn--sm" aria-pressed={v.guessOk === true} onClick={() => send('judge', { ok: true })}>Count it as right</button>
              <button type="button" className="btn btn--sm" aria-pressed={v.guessOk === false} onClick={() => send('judge', { ok: false })}>Count it as wrong</button>
            </div>
          )}
        </Card>
      )}

      <div className="compare">
        <div>
          <p className="secret__label">Everyone else had</p>
          <Face type={r.type} content={v.a} size="sm" />
        </div>
        <div>
          <p className="secret__label">The imposter had</p>
          <Face type={r.type} content={v.b} imposter={v.b === null} size="sm" />
        </div>
      </div>

      <Card>
        <h2 className="h-sm">Votes for the imposter</h2>
        <Bars players={S.players} tally={v.tally} hit={v.imposter} />
        {v.broken.imposter && (
          <>
            <p className="mut small tie-note">{tieNote('imposter', v, view.nameOf)}</p>
            {v.broken.imposter === 'runoff' && <Bars players={S.players} tally={v.runoffTally.imposter} hit={v.imposter} only={v.runoff.imposter} />}
          </>
        )}
      </Card>
      {v.accomplice && (
        <Card>
          <div className="card__head">
            <h2 className="h-sm">Votes for the third imposter</h2>
            <span className="mut small">{v.caught3 ? 'Caught' : 'Got away'}</span>
          </div>
          <Bars players={S.players} tally={v.tally3} hit={v.accomplice} />
          {v.broken.third && <p className="mut small tie-note">{tieNote('third', v, view.nameOf)}</p>}
        </Card>
      )}

      <ActionBar>
        {view.isHost
          ? <Primary className="btn--block" onClick={() => send('next')}>Next round</Primary>
          : <ShinyText text={`Waiting for ${view.nameOf(S.host)} to start the next round`} color="#a9a297" shineColor="#f2ede4" speed={3} className="wait" />}
      </ActionBar>
    </>
  );
}
