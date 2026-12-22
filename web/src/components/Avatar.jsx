import { hueOf, initial } from '../lib.js';

export default function Avatar({ name, size }) {
  return (
    <span className="av" style={{ '--h': hueOf(name), ...(size ? { '--av': size + 'px' } : null) }} aria-hidden="true">
      {initial(name)}
    </span>
  );
}
