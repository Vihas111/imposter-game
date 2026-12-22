// What a player was given: a word, a picture, a YouTube clip, or (aware mode) nothing but "Imposter".
export default function Face({ type, content, imposter, sub, size = 'lg' }) {
  if (imposter || content == null) {
    return (
      <div className={`face face--imposter face--${size}`}>
        <span className="face__imposter">Imposter</span>
        {sub && <span className="face__sub">{sub}</span>}
      </div>
    );
  }
  if (type === 'image') return <div className={`face face--media face--${size}`}><img src={content} alt="The secret picture" /></div>;
  if (type === 'youtube') {
    return (
      <div className={`face face--media face--${size}`}>
        <iframe src={`https://www.youtube-nocookie.com/embed/${content}`} title="The secret clip"
          allow="encrypted-media; picture-in-picture" allowFullScreen />
      </div>
    );
  }
  return <div className={`face face--word face--${size}`}><span className="face__word">{content}</span></div>;
}
