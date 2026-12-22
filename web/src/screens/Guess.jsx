import { useState } from 'react';
import DecryptedText from '../reactbits/DecryptedText.jsx';
import ShinyText from '../reactbits/ShinyText.jsx';
import '../reactbits/ShinyText.css';
import Card from '../components/Card.jsx';
import ActionBar, { Primary } from '../components/ActionBar.jsx';
import { TYPE } from '../lib.js';

// The imposter was voted out. Before the reveal they get one guess at the secret.
export default function Guess({ S, view, pid, send, toast }) {
  const r = S.round;
  const me = r.guessing === pid;
  const [text, setText] = useState('');
  const what = TYPE[r.type].one;
  // with a third imposter, a right guess only wins if the third imposter wasn't caught too
  const unless = S.settings.thirdImposter ? ', unless the third imposter was caught too' : '';
  const submit = (e) => {
    e?.preventDefault();
    if (!text.trim()) return toast('Type a guess first');
    send('guess', { text });
  };

  if (me) {
    return (
      <>
        <header className="screen__head">
          <h1 className="h-lg">You’ve been caught</h1>
          <p className="mut">
            {r.type === 'word'
              ? `Guess the word everyone else had. Get it right and you still win${unless}.`
              : `Describe the ${what} everyone else had. The host decides if you got it, and a right guess still wins${unless}.`}
          </p>
        </header>
        <Card>
          <form className="guess" onSubmit={submit}>
            <label htmlFor="guess">{r.type === 'word' ? 'Your guess' : `What was the ${what}?`}</label>
            <input id="guess" value={text} maxLength={60} autoFocus autoComplete="off" placeholder={r.type === 'word' ? 'The secret word' : `Describe the ${what}`}
              onChange={(e) => setText(e.target.value)} />
          </form>
        </Card>
        <ActionBar why="You get one guess.">
          <Primary className="btn--block" onClick={submit}>Lock in my guess</Primary>
        </ActionBar>
      </>
    );
  }

  const name = view.nameOf(r.guessing);
  return (
    <>
      <header className="screen__head">
        <h1 className="h-lg"><DecryptedText text={name} animateOn="view" sequential speed={45} className="red" encryptedClassName="red dim" /> was the imposter</h1>
        <p className="mut">You caught them. Now they get one guess at the {what}. If they get it, they still win{unless}.</p>
      </header>
      <ActionBar>
        <ShinyText text={`Waiting for ${name} to guess`} color="#a9a297" shineColor="#f2ede4" speed={3} className="wait" />
        {view.isHost && <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={() => send('skipGuess')}>Skip the guess</button>}
      </ActionBar>
    </>
  );
}
