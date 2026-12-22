import { useEffect, useState } from 'react';
import FlipCard from '../reactbits/FlipCard.jsx';
import '../reactbits/FlipCard.css';
import Face from './Face.jsx';
import { useWidth } from './useWidth.js';
import { TYPE, reduceMotion } from '../lib.js';

/**
 * Your secret for this round on a React Bits FlipCard. It deals face down and turns over
 * on its own; tap it (or the button) to hide it again, say when you share your screen.
 * A YouTube clip only turns with the button, so taps on the player still work.
 */
export default function SecretCard({ round }) {
  const [box, w] = useWidth(300);
  const [shown, setShown] = useState(reduceMotion);
  useEffect(() => {
    if (shown) return;
    const t = setTimeout(() => setShown(true), 450);
    return () => clearTimeout(t);
    // only on a new round
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.id]);

  const aware = round.aware;
  const type = round.type;
  const width = Math.min(w, 540);
  const height = aware || type === 'word'
    ? Math.round(Math.max(220, Math.min(width * 0.6, 320)))
    : type === 'youtube'
      ? Math.round(width * 9 / 16 + 24)
      : Math.round(Math.min(width * 0.9, 520, (typeof innerHeight === 'number' ? innerHeight : 800) * 0.62));
  const clip = type === 'youtube' && !aware;
  const what = aware ? 'role' : TYPE[type].one;

  return (
    <div className="secret" ref={box}>
      <p className="secret__label">{aware ? 'Your role' : TYPE[type].yours}</p>
      <FlipCard
        flipped={shown} onFlipChange={setShown}
        width={width} height={height} radius={22}
        flipOnClick={!clip} draggable={!clip} tilt={!clip} tiltMax={6} glareOpacity={0.12} hoverScale={1.01}
        background={aware ? '#1d0f12' : '#171615'} color="#f2ede4" shadowOpacity={0.55}
        ariaLabel={shown ? `Hide your ${what}` : `Show your ${what}`}
        className={`secret__card${aware ? ' is-imposter' : ''}`}
        front={(
          <div className="cover">
            <span className="cover__mark" aria-hidden="true" />
            <span className="cover__text">{clip ? 'Press Show to see your clip' : `Tap to see your ${what}`}</span>
          </div>
        )}
        back={<Face type={type} content={aware ? null : round.content} imposter={aware} sub={aware ? 'You don’t get the secret. Blend in.' : null} />}
      />
      <button type="button" className="btn btn--ghost btn--sm secret__toggle" onClick={() => setShown((v) => !v)} aria-pressed={!shown}>
        {shown ? `Hide your ${what}` : `Show your ${what}`}
      </button>
    </div>
  );
}
