import Radar from '../reactbits/Radar.jsx';

// A slow amber radar sweep behind everything: someone is being looked for. It is not drawn at
// all when effects are off, and Radar itself holds still under reduced motion.
export default function Background({ animate }) {
  return (
    <div className="bg" aria-hidden="true">
      {animate && (
        <Radar color="#f3b23a" speed={0.35} trail={0.4} scale={1.25} ringCount={5} spokeCount={8} ticks={false}
          targets={3} clutter={0.12} glow={0.25} brightness={0.8} gridOpacity={0.55} opacity={0.42}
          centerX={0.78} centerY={0.92} mouseInteraction={false} grain={0.04} />
      )}
      <div className="bg__shade" />
    </div>
  );
}
