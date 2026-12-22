import { useState } from 'react';
import DecryptedText from '../reactbits/DecryptedText.jsx';
import Card from '../components/Card.jsx';

const HOW = [
  ['Make a room', 'and share the code or invite link with your call.'],
  ['Fill the pool', 'with words, pictures or YouTube links, in secret.'],
  ['Give clues', 'out loud. Everyone has the same secret except the imposter.'],
  ['Vote', 'for who’s faking it. A caught imposter gets one guess at the word.'],
];

export default function Home({ enter, urlRoom, toast }) {
  const [name, setName] = useState(localStorage.name || '');
  const [code, setCode] = useState(urlRoom);

  const go = (c) => {
    if (!name.trim()) return toast('Enter your name first');
    enter(name, c);
  };
  const join = (e) => {
    e.preventDefault();
    if (code.length < 4) return toast('Room codes are 4 letters');
    go(code);
  };

  const joinForm = (
    <form className="join" onSubmit={join}>
      <label htmlFor="code">{urlRoom ? 'Room code' : 'Join a friend’s room'}</label>
      <div className="row">
        <input id="code" className="code-input" value={code} maxLength={4} placeholder="ABCD" autoComplete="off"
          autoCapitalize="characters" spellCheck="false" inputMode="text"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
        <button type="submit" className={`btn ${urlRoom ? 'btn--primary' : ''}`}>Join</button>
      </div>
    </form>
  );
  const create = (
    <button type="button" className={`btn btn--block ${urlRoom ? 'btn--ghost' : 'btn--primary btn--big'}`} onClick={() => go('')}>
      Create a new room
    </button>
  );

  return (
    <div className="home">
      <header className="hero">
        <h1 className="hero__title">
          <span>Find the</span>
          <span><DecryptedText text="imposter" animateOn="view" sequential speed={55} className="amber" encryptedClassName="amber dim" /></span>
        </h1>
        <p className="hero__lead">Everyone gets the same word, picture or clip except one player. Talk it over on your call, then vote for who’s faking it.</p>
      </header>

      <Card className="home__form">
        <label htmlFor="name">What should we call you?</label>
        <input id="name" value={name} maxLength={20} placeholder="Your name" autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(code.length === 4 ? code : ''); } }} />
        {urlRoom ? <>{joinForm}<div className="or">or</div>{create}</> : <>{create}<div className="or">or</div>{joinForm}</>}
      </Card>

      <section className="how" aria-label="How to play">
        <h2 className="h-sm">How it works</h2>
        <ol>
          {HOW.map(([b, rest]) => <li key={b}><b>{b}</b> {rest}</li>)}
        </ol>
      </section>
    </div>
  );
}
