import SpotlightCard from '../reactbits/SpotlightCard.jsx';
import '../reactbits/SpotlightCard.css';

// Every panel: a React Bits SpotlightCard with a faint lamp that follows the pointer.
export default function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return (
    <SpotlightCard theme="dark" spotlightColor="rgba(243, 178, 58, 0.16)" intensity={0.1} spotlightSize={300}
      borderGlow={0.35} flare={false} className={`card ${className}`} {...rest}>
      {Tag === 'section' ? children : <Tag>{children}</Tag>}
    </SpotlightCard>
  );
}
