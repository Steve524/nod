import type { ClayAvatarState } from '../lib/clay-avatar';
import type { Size } from './bot-avatar';
import './nod-buddy.css';

export default function NodBuddy({
  size = 'md',
  state = 'idle',
  pokeable = false,
  paused = false,
}: {
  size?: Size;
  state?: ClayAvatarState;
  pokeable?: boolean;
  paused?: boolean;
}) {
  return (
    <span
      className={`nod-buddy nod-buddy-${size} nod-buddy-${state}${pokeable ? ' nod-buddy-pokeable' : ''}${paused ? ' nod-buddy-paused' : ''}`}
      aria-hidden="true"
    >
      <span className="nod-buddy-aura" />
      <span className="nod-buddy-shadow" />
      <span className="nod-buddy-art-wrap">
        <img className="nod-buddy-art" src="/nod-buddy.png" alt="" draggable={false} />
        <span className="nod-buddy-blink nod-buddy-blink-left" />
        <span className="nod-buddy-blink nod-buddy-blink-right" />
        <span className="nod-buddy-spark nod-buddy-spark-one" />
        <span className="nod-buddy-spark nod-buddy-spark-two" />
        <span className="nod-buddy-spark nod-buddy-spark-three" />
      </span>
    </span>
  );
}
