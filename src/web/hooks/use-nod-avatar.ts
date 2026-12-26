import { useSyncExternalStore } from 'react';
import { parseNodClayAvatar } from '../../shared/clay-avatar';
import { sessionStore } from '../lib/session';

const savedAvatar = () => sessionStore.getSnapshot().session?.settings?.nodAvatar;

export function useNodAvatar() {
  return parseNodClayAvatar(useSyncExternalStore(sessionStore.subscribe, savedAvatar, savedAvatar));
}
