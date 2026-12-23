import type { ClayAvatarState } from '../lib/clay-avatar';
import type { Size } from './bot-avatar';
import './nod-buddy.css';

export default function NodBuddy({
  size = 'md',
  state = 'idle',
  paused = false,
}: {
  size?: Size;
  state?: ClayAvatarState;
  pokeable?: boolean;
  paused?: boolean;
}) {
  return (
    <span
      className={`nod-buddy nod-buddy-${size} nod-buddy-${state}${paused ? ' nod-buddy-paused' : ''}`}
      aria-hidden="true"
    />
  );
}
