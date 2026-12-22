import { TYPE } from '../lib.js';

// A small reminder of your own secret while you vote.
export default function Reminder({ round }) {
  if (round.aware) return <p className="reminder">You’re the <b className="red">imposter</b>. You never saw the secret.</p>;
  const t = round.type;
  return (
    <p className="reminder">
      {TYPE[t].yours}:
      {t === 'word' && <b>{round.content}</b>}
      {t === 'image' && <img src={round.content} alt="your picture" />}
      {t === 'youtube' && <img src={`https://i.ytimg.com/vi/${round.content}/default.jpg`} alt="your clip" />}
    </p>
  );
}
